export function commentaireHtml(texte: string): string {
  const blocs: string[] = [];
  let liste = '';
  for (const ligne of texte.split(/\r?\n/)) {
    const item = ligne.match(/^(?:([-*])|(\d+)\.) (.+)$/);
    const format = item ? (item[2] ? 'ol' : 'ul') : '';
    if (format !== liste) {
      if (liste) blocs.push(`</${liste}>`);
      if (format) blocs.push(`<${format}>`);
      liste = format;
    }
    const contenu = (item?.[3] ?? ligne).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/\*([^*]+?)\*/g, '<em>$1</em>');
    if (liste) blocs.push(`<li>${contenu}</li>`);
    else if (contenu) blocs.push(`<p>${contenu}</p>`);
  }
  if (liste) blocs.push(`</${liste}>`);
  return blocs.join('');
}
