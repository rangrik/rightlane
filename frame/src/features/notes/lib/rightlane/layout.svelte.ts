// Right Lane: how the Notes page is laid out, remembered between visits.

const KEY = "rightlane.notes.layout";

type Layout = { listHidden: boolean; wide: boolean; outline: boolean };

const DEFAULTS: Layout = { listHidden: false, wide: false, outline: true };

function read(): Layout {
  try {
    const stored = JSON.parse(localStorage.getItem(KEY) ?? "null") as Partial<Layout> | null;
    return {
      listHidden: stored?.listHidden === true,
      wide: stored?.wide === true,
      outline: stored?.outline !== false,
    };
  } catch {
    return { ...DEFAULTS };
  }
}

class NotesLayout {
  #state = $state<Layout>(read());

  get listHidden() {
    return this.#state.listHidden;
  }
  get wide() {
    return this.#state.wide;
  }
  get outline() {
    return this.#state.outline;
  }

  toggle(key: keyof Layout) {
    this.#state[key] = !this.#state[key];
    try {
      localStorage.setItem(KEY, JSON.stringify(this.#state));
    } catch {
      // Private storage may be unavailable; the layout still changes.
    }
  }
}

export const notesLayout = new NotesLayout();
