$adb = "C:\AndroidSDK\platform-tools\adb.exe"
$outDir = "C:\Users\PC Gaming\beer_catalog\tools\device-check-out"
$navBitacora = @(457, 2650)
$durationMs = 1200
$y = 1356
$xFrom = 200   # dedo a la izquierda
$xTo = 1000    # dedo a la derecha -> pestaña anterior (Barra)

$delays = @(0, 100, 300, 600)
foreach ($d in $delays) {
    # Vuelve a Bitacora para partir siempre del mismo estado
    & $adb shell input tap $navBitacora[0] $navBitacora[1]
    Start-Sleep -Milliseconds 900

    $swipeJob = Start-Job -ScriptBlock {
        param($adbPath, $x1, $y1, $x2, $y2, $dur)
        & $adbPath shell input swipe $x1 $y1 $x2 $y2 $dur
    } -ArgumentList $adb, $xFrom, $y, $xTo, $y, $durationMs

    Start-Sleep -Milliseconds $d
    $shot = Join-Path $outDir "swipe_t$d.png"
    Start-Process -FilePath $adb -ArgumentList @("exec-out", "screencap", "-p") -NoNewWindow -Wait -RedirectStandardOutput $shot
    Write-Output "capturado t=${d}ms -> $shot"

    Wait-Job $swipeJob | Out-Null
    Remove-Job $swipeJob | Out-Null
    Start-Sleep -Milliseconds 500
}
