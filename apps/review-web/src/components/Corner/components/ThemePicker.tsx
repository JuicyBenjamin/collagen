import { createSignal, For } from "solid-js";
import { currentAsCustom, EDITABLE, NEW, themeFromText, toHex } from "~/theme";
import { NAME_MAX, nameOf, savedValue, THEMES, type Saved } from "~/themeData";
import { themeNow } from "~/themeNow";
import { Appear } from "~/components/Appear";

/** A name as the select shows it: as much as fits beside its arrow at its one width. */
const SHOWN_MAX = 14;
const shown = (name: string): string => (name.length > SHOWN_MAX ? `${name.slice(0, SHOWN_MAX - 1).trimEnd()}…` : name);

/** The theme switch, the same on every page: one of daisyUI's, collagen's
 *  own, or one of the person's — as many as they make, each named, edited
 *  here a colour at a time or pasted whole (CSS, or a daisyUI theme
 *  generator link). Collagen keeps them (themeNow), so the person's agent
 *  can choose and add them too (set-theme), and every open page follows.
 *  Edit sits left of the select: it comes and goes without moving the
 *  select or anything right of it. */
export function ThemePicker() {
  const themes = themeNow.themes;
  const commit = themeNow.commit;
  const [editing, setEditing] = createSignal(false);
  const [pasted, setPasted] = createSignal("");
  const [unread, setUnread] = createSignal(false);
  const saved = () => themes().saved;
  const chosen = () => themes().chosen;
  /** the person's own theme on show, when one is */
  const own = () => saved().find((theme) => savedValue(theme.id) === chosen()) ?? null;

  /** the one on show, changed */
  const change = (update: (theme: Saved) => Saved) => {
    const now = own();
    if (now) commit({ ...themes(), saved: saved().map((theme) => (theme.id === now.id ? update(theme) : theme)) });
  };
  const choose = (value: string) => {
    if (value !== NEW) {
      // another theme on show: the editor of the last one closes
      setEditing(false);
      return commit({ ...themes(), chosen: value });
    }
    // a new one starts as the theme on show
    const id = crypto.randomUUID().slice(0, 8);
    commit({ chosen: savedValue(id), saved: [...saved(), { ...currentAsCustom(), id, name: `Theme ${saved().length + 1}` }] });
    setEditing(true);
  };
  const remove = () => {
    const now = own();
    if (!now) return;
    setEditing(false);
    commit({ chosen: "", saved: saved().filter((theme) => theme.id !== now.id) });
  };
  const paste = async () => {
    const parsed = await themeFromText(pasted());
    setUnread(parsed === null);
    if (!parsed) return;
    change((theme) => ({ ...theme, scheme: parsed.scheme, vars: { ...theme.vars, ...parsed.vars } }));
    setPasted("");
  };

  return (
    <div class="theme-pick">
      <span class="theme-select">
        {/* left of the select, opening across: the select stays where it is */}
        <Appear when={own()} way="across">
          {() => (
            <button type="button" class="btn btn-xs" aria-expanded={editing() ? "true" : "false"} onClick={() => setEditing(!editing())}>
              {editing() ? "Done" : "Edit"}
            </button>
          )}
        </Appear>
        <select class="select select-xs" aria-label="Theme" title={own()?.name ?? "The page's theme"} value={chosen()} onChange={(event) => choose(event.currentTarget.value)}>
        <For each={THEMES}>
          {(theme) => (
            <option value={theme.name} selected={chosen() === theme.name}>
              {theme.label}
            </option>
          )}
        </For>
        <optgroup label="Saved">
          <For each={saved()}>
            {(theme) => (
              <option value={savedValue(theme.id)} selected={chosen() === savedValue(theme.id)} title={theme.name}>
                {shown(theme.name)}
              </option>
            )}
          </For>
          <option value={NEW}>New theme…</option>
        </optgroup>
        </select>
      </span>
      <Appear when={editing() && own()} over>
        {(theme) => (
          <div class="theme-editor">
            <label class="theme-name">
              Name
              <input
                class="input input-xs"
                maxlength={NAME_MAX}
                value={theme().name}
                onChange={(event) => change((current) => ({ ...current, name: nameOf(event.currentTarget.value, current.name) }))}
              />
            </label>
            <div class="theme-colours">
              <For each={EDITABLE}>
                {([name, label]) => (
                  <label>
                    <input type="color" value={toHex(theme().vars[name] ?? "#000")} onInput={(event) => change((current) => ({ ...current, vars: { ...current.vars, [name]: event.currentTarget.value } }))} />
                    {label}
                  </label>
                )}
              </For>
              <label>
                <select class="select select-xs" onChange={(event) => change((current) => ({ ...current, scheme: event.currentTarget.value === "dark" ? "dark" : "light" }))}>
                  <option value="light" selected={theme().scheme === "light"}>
                    Light
                  </option>
                  <option value="dark" selected={theme().scheme === "dark"}>
                    Dark
                  </option>
                </select>
              </label>
            </div>
            <textarea class="textarea" rows={3} placeholder="Paste a theme generator link, or a theme's CSS" value={pasted()} onInput={(event) => (setPasted(event.currentTarget.value), setUnread(false))} />
            <div class="theme-editor-foot">
              <a href="https://daisyui.com/theme-generator/" target="_blank" rel="noreferrer">
                Powered by daisyUI
              </a>
              <Appear when={unread()}>{() => <span class="theme-unread">No theme variables in it</span>}</Appear>
              <button type="button" class="btn btn-xs btn-soft btn-error theme-delete" onClick={remove}>
                Delete
              </button>
              <button type="button" class="btn btn-xs" disabled={pasted().trim() === ""} onClick={() => void paste()}>
                Use pasted
              </button>
            </div>
          </div>
        )}
      </Appear>
    </div>
  );
}
