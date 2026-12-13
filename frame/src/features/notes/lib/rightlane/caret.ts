// Right Lane: puts the caret under a note's title once its editor shows it,
// so a daily note opens ready to write in rather than in its title.

const FRAMES = 90;

function frame(): Promise<void> {
  return new Promise((done) => requestAnimationFrame(() => done()));
}

/** Waits for the editor in `root` to show `title`, then places the caret on
 *  the line after the note's last text, making that line if there is none. */
export async function writeUnder(root: ParentNode, title: string): Promise<void> {
  for (let count = 0; count < FRAMES; count++) {
    const document = root.querySelector<HTMLElement>(".note-document");
    const heading = document?.firstElementChild;
    if (document && heading?.tagName === "H1" && heading.textContent?.trim() === title) {
      const hint = document.querySelector<HTMLElement>(".note-hint");
      if (hint) {
        hint.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true }));
        return;
      }
      const last = [...document.children]
        .reverse()
        .find((child) => (child as HTMLElement).isContentEditable !== false);
      document.focus();
      const range = window.document.createRange();
      range.selectNodeContents(last ?? document);
      range.collapse(false);
      const selection = window.getSelection();
      selection?.removeAllRanges();
      selection?.addRange(range);
      return;
    }
    await frame();
  }
}
