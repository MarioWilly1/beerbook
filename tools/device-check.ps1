<#
  device-check.ps1
  Mide fluidez del swipe de pestañas en el móvil real, sin intervención manual.
  Reinicia gfxinfo, hace 10 swipes alternos, captura 3 pantallazos a mitad de un
  swipe lento y comprueba si alguno sale en negro, y vuelca gfxinfo + logcat.
#>

$adb = "C:\AndroidSDK\platform-tools\adb.exe"
$pkg = "com.mariowilly.beerbook"
$outDir = Join-Path $PSScriptRoot "device-check-out"
New-Item -ItemType Directory -Force -Path $outDir | Out-Null

function Invoke-Adb {
    param([string[]]$ArgList)
    & $adb @ArgList
}

# 1. Dispositivo conectado
$devices = & $adb devices
$hasDevice = $false
foreach ($line in $devices) {
    if ($line -match "\tdevice$") { $hasDevice = $true }
}
if (-not $hasDevice) {
    Write-Error "No hay ningun dispositivo adb conectado."
    exit 1
}

# 2. Reinicia contadores de gfxinfo
Invoke-Adb @("shell", "dumpsys", "gfxinfo", $pkg, "reset") | Out-Null

# 3. Logcat limpio y captura en segundo plano (filtrado a WebView/Chromium + el propio paquete)
Invoke-Adb @("logcat", "-c")
$logFile = Join-Path $outDir "logcat.txt"
$logcatJob = Start-Job -ScriptBlock {
    param($adbPath, $logFile)
    & $adbPath logcat -v time "chromium:V" "cr_*:V" "WebView*:V" "*:S" > $logFile
} -ArgumentList $adb, $logFile

# 4. Geometria de pantalla
$sizeOut = Invoke-Adb @("shell", "wm", "size")
if ($sizeOut -match "(\d+)x(\d+)") {
    $w = [int]$Matches[1]
    $h = [int]$Matches[2]
} else {
    $w = 1220; $h = 2712
}
$y = [int]($h * 0.5)
$xLeft = [int]($w * 0.15)
$xRight = [int]($w * 0.85)
$durationMs = 700

# 5. 10 swipes alternos izquierda/derecha; en los swipes 2, 5 y 8 se captura pantallazo a mitad de gesto
$screens = @()
for ($i = 1; $i -le 10; $i++) {
    if ($i % 2 -eq 1) {
        $x1 = $xRight; $x2 = $xLeft   # swipe hacia la izquierda (siguiente pestaña)
    } else {
        $x1 = $xLeft; $x2 = $xRight   # swipe hacia la derecha (pestaña anterior)
    }

    if ($i -in 2, 5, 8) {
        # Lanza el swipe en paralelo para poder capturar a mitad de gesto
        $swipeJob = Start-Job -ScriptBlock {
            param($adbPath, $x1, $y1, $x2, $y2, $dur)
            & $adbPath shell input swipe $x1 $y1 $x2 $y2 $dur
        } -ArgumentList $adb, $x1, $y, $x2, $y, $durationMs

        Start-Sleep -Milliseconds ([int]($durationMs / 2))
        $shotPath = Join-Path $outDir ("mid_swipe_$i.png")
        Start-Process -FilePath $adb -ArgumentList @("exec-out", "screencap", "-p") `
            -NoNewWindow -Wait -RedirectStandardOutput $shotPath
        $screens += $shotPath

        Wait-Job $swipeJob | Out-Null
        Remove-Job $swipeJob | Out-Null
    } else {
        Invoke-Adb @("shell", "input", "swipe", $x1, $y, $x2, $y, $durationMs)
    }
    Start-Sleep -Milliseconds 300
}

# 6. Deja asentar y para la captura de logcat
Start-Sleep -Milliseconds 500
Stop-Job $logcatJob -ErrorAction SilentlyContinue | Out-Null
Receive-Job $logcatJob -ErrorAction SilentlyContinue | Out-Null
Remove-Job $logcatJob -Force -ErrorAction SilentlyContinue | Out-Null

# 7. Vuelca gfxinfo tras los swipes
$gfxFile = Join-Path $outDir "gfxinfo.txt"
$gfxOut = Invoke-Adb @("shell", "dumpsys", "gfxinfo", $pkg)
$gfxOut | Out-File -FilePath $gfxFile -Encoding utf8

# 8. Parsea totales/percentiles (primer bloque "Graphics info for pid" = stats acumuladas desde el reset)
$gfxText = $gfxOut -join "`n"
$totalFrames = 0; $jankyPct = 0; $p90 = 0; $p95 = 0; $p99 = 0
if ($gfxText -match "Total frames rendered:\s*(\d+)") { $totalFrames = [int]$Matches[1] }
if ($gfxText -match "Janky frames:\s*\d+\s*\(([\d.]+)%\)") { $jankyPct = [double]$Matches[1] }
if ($gfxText -match "90th percentile:\s*(\d+)ms") { $p90 = [int]$Matches[1] }
if ($gfxText -match "95th percentile:\s*(\d+)ms") { $p95 = [int]$Matches[1] }
if ($gfxText -match "99th percentile:\s*(\d+)ms") { $p99 = [int]$Matches[1] }

# 9. Comprueba si algun pantallazo mid-swipe esta en negro (brillo medio muy bajo)
Add-Type -AssemblyName System.Drawing
function Test-IsBlack {
    param([string]$Path)
    try {
        $bmp = New-Object System.Drawing.Bitmap($Path)
        $stepX = [Math]::Max(1, [int]($bmp.Width / 40))
        $stepY = [Math]::Max(1, [int]($bmp.Height / 80))
        $total = 0.0; $count = 0
        for ($x = 0; $x -lt $bmp.Width; $x += $stepX) {
            for ($y2 = 0; $y2 -lt $bmp.Height; $y2 += $stepY) {
                $c = $bmp.GetPixel($x, $y2)
                $total += (0.299 * $c.R + 0.587 * $c.G + 0.114 * $c.B)
                $count++
            }
        }
        $bmp.Dispose()
        $avg = $total / $count
        return @{ IsBlack = ($avg -lt 8); Avg = [math]::Round($avg, 1) }
    } catch {
        return @{ IsBlack = $false; Avg = -1 }
    }
}

$blackCount = 0
$screenResults = @()
foreach ($s in $screens) {
    $r = Test-IsBlack -Path $s
    $screenResults += "$(Split-Path $s -Leaf): brillo medio $($r.Avg) $(if ($r.IsBlack) { '-> NEGRO' } else { '' })"
    if ($r.IsBlack) { $blackCount++ }
}

# 10. Resultado
Write-Output "RESULTADO device-check"
Write-Output "======================="
Write-Output ("Frames totales: {0}" -f $totalFrames)
Write-Output ("Frames lentos (janky): {0}%" -f $jankyPct)
Write-Output ("p90: {0} ms" -f $p90)
Write-Output ("p95: {0} ms" -f $p95)
Write-Output ("p99: {0} ms" -f $p99)
Write-Output ("Pantallazos en negro: {0} / {1}" -f $blackCount, $screens.Count)
Write-Output ""
Write-Output "Detalle pantallazos:"
$screenResults | ForEach-Object { Write-Output "  $_" }
Write-Output ""
Write-Output ("gfxinfo completo: {0}" -f $gfxFile)
Write-Output ("logcat: {0}" -f $logFile)
Write-Output ("pantallazos: {0}" -f $outDir)

# 11. REGRESION — "al volver a Barra desde otra pestaña, a veces aparecía
# Comunidad en vez de Catálogo" (NativeSwipeTabs mantiene montada a LaBarra
# como vecino precargado; LaBarra.js ahora resetea su sub-pestaña a
# "catalogo" en cada location.key nuevo). Repite el cruce de pestañas de
# las dos formas que antes disparaban el bug: un tap directo (cruce
# instantáneo) y un swipe real que supera el umbral de commit de Embla
# (recorrido largo y rápido, > la mitad del ancho de pantalla), dejando
# pasar más de PRELOAD_DELAY_MS (500ms) entre medio para forzar el peor
# caso (vecino ya precargado/mantenido vivo).
function Test-SubTabReset {
    param([string]$Metodo)  # "tap" o "swipe"

    Invoke-Adb @("shell", "am", "force-stop", $pkg) | Out-Null
    Start-Sleep -Milliseconds 500
    Invoke-Adb @("shell", "am", "start", "-n", "$pkg/.MainActivity") | Out-Null
    Start-Sleep -Milliseconds 2500

    $navY       = [int]($h * 0.977)
    $barraX     = [int]($w * 0.125)
    $bitacoraX  = [int]($w * 0.375)

    # Entra a Barra y cambia a Comunidad (el caso que antes quedaba "pegado")
    Invoke-Adb @("shell", "input", "tap", $barraX, $navY)
    Start-Sleep -Milliseconds 900
    Invoke-Adb @("shell", "input", "tap", 568, 1097)  # botón "Comunidad"
    Start-Sleep -Milliseconds 600

    # Sale de Barra hacia Bitácora
    if ($Metodo -eq "swipe") {
        Invoke-Adb @("shell", "input", "swipe", [int]($w * 0.85), [int]($h * 0.5), [int]($w * 0.1), [int]($h * 0.5), 150)
    } else {
        Invoke-Adb @("shell", "input", "tap", $bitacoraX, $navY)
    }
    Start-Sleep -Milliseconds 900

    Start-Sleep -Milliseconds 700  # supera PRELOAD_DELAY_MS (500ms): peor caso, vecino ya precargado

    # Vuelve a Barra
    if ($Metodo -eq "swipe") {
        Invoke-Adb @("shell", "input", "swipe", [int]($w * 0.1), [int]($h * 0.5), [int]($w * 0.85), [int]($h * 0.5), 150)
    } else {
        Invoke-Adb @("shell", "input", "tap", $barraX, $navY)
    }
    Start-Sleep -Milliseconds 900

    $shot = Join-Path $outDir "regresion_subtab_$Metodo.png"
    Start-Process -FilePath $adb -ArgumentList @("exec-out", "screencap", "-p") -NoNewWindow -Wait -RedirectStandardOutput $shot

    $bmp = New-Object System.Drawing.Bitmap($shot)
    # Muestrea el borde superior de los botones Catálogo/Comunidad: el activo
    # tiene borde dorado (#d4af37, R=212), el inactivo borde oscuro (#2e2215, R=46).
    $catR = 0; $comR = 0; $n = 0
    for ($dx = -20; $dx -le 20; $dx += 5) {
        $catR += ($bmp.GetPixel(206 + $dx, 1105)).R
        $comR += ($bmp.GetPixel(568 + $dx, 1105)).R
        $n++
    }
    $bmp.Dispose()
    $catR = $catR / $n; $comR = $comR / $n
    $pass = $catR -gt $comR

    [PSCustomObject]@{
        Metodo  = $Metodo
        CatR    = [math]::Round($catR, 0)
        ComR    = [math]::Round($comR, 0)
        Pass    = $pass
        Shot    = $shot
    }
}

Write-Output ""
Write-Output "REGRESION sub-pestaña Barra (Catálogo/Comunidad)"
Write-Output "================================================="
$r1 = Test-SubTabReset -Metodo "tap"
$r2 = Test-SubTabReset -Metodo "swipe"
foreach ($r in @($r1, $r2)) {
    $verdict = if ($r.Pass) { "PASS (volvió a Catálogo)" } else { "FAIL (quedó en Comunidad)" }
    Write-Output ("  [{0}] brillo-R Catálogo={1} Comunidad={2} -> {3}" -f $r.Metodo, $r.CatR, $r.ComR, $verdict)
}
Write-Output ("  capturas: {0}" -f (Join-Path $outDir "regresion_subtab_*.png"))

# 12. REGRESION (estrés) — 30 cruces consecutivos Bitácora<->Barra sin
# relanzar la app entre medio (peor caso real: LaBarra nunca se destruye
# del todo, queda viva como vecino precargado durante toda la tanda).
# Mario exige 0 fallos antes de dar el Lote A por cerrado.
function Test-SubTabResetLoop {
    param([int]$Reps = 30)

    Invoke-Adb @("shell", "am", "force-stop", $pkg) | Out-Null
    Start-Sleep -Milliseconds 500
    Invoke-Adb @("shell", "am", "start", "-n", "$pkg/.MainActivity") | Out-Null
    Start-Sleep -Milliseconds 2500

    $navY = [int]($h * 0.977); $barraX = [int]($w * 0.125); $bitacoraX = [int]($w * 0.375)
    Invoke-Adb @("shell", "input", "tap", $barraX, $navY)
    Start-Sleep -Milliseconds 900

    $fails = @()
    for ($i = 1; $i -le $Reps; $i++) {
        Invoke-Adb @("shell", "input", "tap", 568, 1105)  # ensucia: cambia a Comunidad
        Start-Sleep -Milliseconds 500

        if ($i % 2 -eq 0) {
            Invoke-Adb @("shell", "input", "swipe", [int]($w * 0.85), [int]($h * 0.5), [int]($w * 0.1), [int]($h * 0.5), 150)
        } else {
            Invoke-Adb @("shell", "input", "tap", $bitacoraX, $navY)
        }
        Start-Sleep -Milliseconds 750

        if ($i % 2 -eq 0) {
            Invoke-Adb @("shell", "input", "swipe", [int]($w * 0.1), [int]($h * 0.5), [int]($w * 0.85), [int]($h * 0.5), 150)
        } else {
            Invoke-Adb @("shell", "input", "tap", $barraX, $navY)
        }
        Start-Sleep -Milliseconds 800

        # Reintenta la captura si Dashboard todavía está en "Cargando
        # cervezas..." (el banner de tabs Catálogo/Comunidad aún no se
        # pintó) — es un timing de red del propio test, no el bug: antes
        # un falso positivo por esto se confundía con una regresión real.
        $shot = Join-Path $outDir "regresion_loop_tmp.png"
        $catR = 0; $comR = 0; $stillLoading = $true
        for ($attempt = 1; $attempt -le 4 -and $stillLoading; $attempt++) {
            if ($attempt -gt 1) { Start-Sleep -Milliseconds 600 }
            Start-Process -FilePath $adb -ArgumentList @("exec-out", "screencap", "-p") -NoNewWindow -Wait -RedirectStandardOutput $shot
            $bmp = New-Object System.Drawing.Bitmap($shot)
            $catR = 0; $comR = 0; $n = 0
            for ($dx = -20; $dx -le 20; $dx += 5) {
                $catR += ($bmp.GetPixel(206 + $dx, 1105)).R
                $comR += ($bmp.GetPixel(568 + $dx, 1105)).R
                $n++
            }
            $bmp.Dispose()
            $catR = $catR / $n; $comR = $comR / $n
            # Ni borde dorado (~212) ni oscuro (~46) en ninguno de los dos
            # botones => todavía no se terminó de pintar la pantalla.
            $stillLoading = ($catR -lt 15) -and ($comR -lt 15)
        }
        if (-not ($catR -gt $comR)) {
            $failShot = Join-Path $outDir "regresion_loop_fail_$i.png"
            Copy-Item $shot $failShot -Force
            $fails += $i
        }
    }
    Remove-Item (Join-Path $outDir "regresion_loop_tmp.png") -ErrorAction SilentlyContinue
    [PSCustomObject]@{ Reps = $Reps; Fails = $fails.Count; FailList = ($fails -join ",") }
}

Write-Output ""
Write-Output "REGRESION (estrés) 30x Bitácora<->Barra sin relanzar"
Write-Output "====================================================="
$rLoop = Test-SubTabResetLoop -Reps 30
Write-Output ("  repeticiones={0} fallos={1} {2}" -f $rLoop.Reps, $rLoop.Fails, $(if ($rLoop.Fails -eq 0) { "-> PASS" } else { "-> FAIL en iteraciones [$($rLoop.FailList)]" }))
