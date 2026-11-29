// What Khalfoun may open from the teacher's folders and Downloads: documents, slides, sheets,
// pictures, sound and video — never a program, a script, a shortcut or an archive.
export const OPENABLE = new Set(['.pdf', '.docx', '.doc', '.pptx', '.ppt', '.ppsx', '.xlsx', '.xls', '.csv', '.txt', '.rtf', '.odt', '.odp', '.ods',
  '.png', '.jpg', '.jpeg', '.gif', '.bmp', '.webp', '.heic', '.mp4', '.mp3', '.wav', '.m4a', '.ogg', '.webm', '.mov', '.wmv', '.avi', '.mkv', '.html', '.htm']);

/** The extension of a file name, lower case («درس.PDF» → «.pdf»), or ''. */
export function extOf(name) {
  const m = /(\.[^.\\/]+)$/.exec(String(name || ''));
  return m ? m[1].toLowerCase() : '';
}

export const canOpen = (name) => OPENABLE.has(extOf(name));
