// El tamaño de la palabra gigante de fondo (.barra-bgword) se calcula a
// partir de su longitud, no con un clamp fijo — así "COLECCIÓN" (9
// letras) y "NIVEL" (5) ocupan proporcionalmente lo mismo en pantalla y
// ninguna se desborda ni se corta contra el overflow:hidden de su
// sección. 65 sale de medir en el navegador real el ancho que ocupa
// "COLECCIÓN" en Playfair Display Bold (≈0.69 × font-size por letra) y
// dejar además un margen de sobra a cada lado.
export const bgWordStyle = (text) => ({
  fontSize: `clamp(3.2rem, ${(65 / text.length).toFixed(1)}vw, 15rem)`,
});
