import { useEffect, useRef, useState } from "react";
import Stage from "./Stage.jsx";
import Inspector from "./Inspector.jsx";
import AssetPanel from "./AssetPanel.jsx";
import ScriptTab from "./ScriptTab.jsx";
import AddUIMenu from "./AddUIMenu.jsx";
import SceneList from "./SceneList.jsx";
import { requestSync, setOpenProject, useCloud } from "./cloud/cloud.js";
import {
  BookOpen,
  Box,
  Braces,
  BringToFront,
  Copy,
  Download,
  Gamepad2,
  FolderPlus,
  Maximize,
  Menu,
  PanelBottom,
  PanelLeft,
  PanelRight,
  Play,
  Redo2,
  SendToBack,
  Square,
  Trash,
  Undo2,
  X,
} from "lucide-react";
import { Splitter } from "./Panels.jsx";
import { useLayout } from "./layout.js";
import { createAudio } from "./engine/audio.js";
import {
  descendants,
  loadProject,
  newId,
  newObject,
  renameProject,
  saveProject,
  soundLibrary,
} from "./project.js";

// One audio engine for the whole editor: previews and games share it.
const audio = createAudio();

// Loads the project from browser storage, then shows the editor.
export default function Editor(props) {
  const { projectId, onExit } = props;
  const [loaded, setLoaded] = useState({ id: null, project: undefined });
  useEffect(() => {
    let live = true;
    loadProject(projectId).then(
      (project) => live && setLoaded({ id: projectId, project }),
      () => live && setLoaded({ id: projectId, project: null }),
    );
    return () => {
      live = false;
    };
  }, [projectId]);

  if (loaded.id !== projectId) {
    return (
      <div className="menu">
        <div className="menu-inner">
          <p className="hint">Opening project…</p>
        </div>
      </div>
    );
  }
  if (!loaded.project) {
    return (
      <div className="menu">
        <div className="menu-inner">
          <p className="error">
            This project could not be opened. Its save may be missing or
            damaged.
          </p>
          <button className="primary" onClick={onExit}>
            Back to menu
          </button>
        </div>
      </div>
    );
  }
  return <EditorView {...props} initial={loaded.project} />;
}

function EditorView({
  projectId,
  initial,
  name: startName,
  onExit,
  onDocs,
  docsOpen,
}) {
  const [project, setProject] = useState(initial);
  const [name, setName] = useState(startName);
  // Selected object ids. The last one is the main one: the Inspector and the resize handles show it.
  const [selection, setSelection] = useState([]);
  const setSelectedId = (id) => setSelection(id ? [id] : []);
  const toggleSelected = (id) =>
    setSelection((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  const [playing, setPlaying] = useState(false);
  const [status, setStatus] = useState("");
  const [saved, setSaved] = useState(true);
  const [tabs, setTabs] = useState([]); // ids of objects whose script is open in a tab
  const [activeTab, setActiveTab] = useState("scene");
  const panels = useLayout();
  const hidden = ["left", "right", "bottom"]
    .filter((k) => !panels.layout[k].open)
    .map((k) => ` hide-${k}`)
    .join("");
  const opened = useRef(project);

  // Save shortly after every change (but not just for opening it, so "last edited" stays honest).
  // Changes in quick succession (dragging, typing) are saved together; leaving saves at once.
  const pending = useRef(null);
  const flush = useRef(() => {});
  useEffect(() => {
    if (project === opened.current) return;
    let ok = true;
    const save = () => {
      flush.current = () => {};
      clearTimeout(pending.current);
      saveProject(projectId, project).then((result) => {
        if (ok) setSaved(result);
        if (result) requestSync(4000); // upload a few seconds after the last change
      });
    };
    flush.current = save;
    clearTimeout(pending.current);
    pending.current = setTimeout(save, 400);
    return () => {
      ok = false;
    };
  }, [project, projectId]);
  useEffect(() => {
    const saveNow = () => flush.current();
    window.addEventListener("pagehide", saveNow);
    setOpenProject(projectId);
    return () => {
      window.removeEventListener("pagehide", saveNow);
      saveNow(); // leaving the editor
      setOpenProject(null);
      requestSync(0); // the sync waits for that save to finish
    };
  }, [projectId]);
  const cloud = useCloud();
  useEffect(() => {
    if (project) audio.setLibrary(soundLibrary(project.assets));
  }, [project]);

  // ---- Undo / redo -------------------------------------------------------
  // Every change to the project is recorded. Changes less than 0.6 s apart (dragging, typing,
  // holding an arrow key) count as one step. Projects are never mutated, so snapshots are cheap.
  const history = useRef({
    past: [],
    future: [],
    last: project,
    at: 0,
    restoring: false,
  });
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);
  useEffect(() => {
    const h = history.current;
    if (project === h.last) return;
    if (h.restoring) {
      h.restoring = false;
    } else {
      const now = Date.now();
      if (now - h.at > 600) {
        h.past.push(h.last);
        if (h.past.length > 100) h.past.shift();
      }
      h.at = now;
      h.future = [];
    }
    h.last = project;
    setCanUndo(h.past.length > 0);
    setCanRedo(h.future.length > 0);
  }, [project]);

  const undoRedo = (from, to) => {
    const h = history.current;
    if (!h[from].length) return;
    h[to].push(project);
    h.restoring = true;
    h.at = 0;
    setProject(h[from].pop());
  };
  const undo = () => undoRedo("past", "future");
  const redo = () => undoRedo("future", "past");

  // ---- Keyboard shortcuts --------------------------------------------------
  const clipboard = useRef(null);
  const keys = useRef(null); // the latest handler, so the listener below never goes stale
  useEffect(() => {
    const listener = (e) => keys.current?.(e);
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, []);

  const { objects, assets, world } = project ?? {
    objects: [],
    assets: { images: {}, sounds: {} },
    world: {},
  };
  const selectedObjects = selection
    .map((id) => objects.find((o) => o.id === id))
    .filter(Boolean);
  const selected = selectedObjects.at(-1);
  const selectedId = selected?.id ?? null;

  // Tabs of deleted objects disappear; if the open one went, the scene shows.
  const tabObjects = tabs
    .map((id) => objects.find((o) => o.id === id))
    .filter(Boolean);
  const scriptObject = tabObjects.find((o) => o.id === activeTab);
  const onScene = !scriptObject;
  const openScript = (id) => {
    setTabs((t) => (t.includes(id) ? t : [...t, id]));
    setActiveTab(id);
    setSelectedId(id);
  };
  const closeTab = (id) => {
    const i = tabs.indexOf(id);
    const rest = tabs.filter((t) => t !== id);
    setTabs(rest);
    if (activeTab === id)
      setActiveTab(rest[Math.min(i, rest.length - 1)] ?? "scene");
  };
  const showTab = (id) => {
    setActiveTab(id);
    if (id !== "scene") setSelectedId(id);
  };

  const setObjects = (fn) =>
    setProject((p) => ({ ...p, objects: fn(p.objects) }));
  // Moving an object (not resizing it) moves everything attached to it as well.
  const update = (id, changes) =>
    setObjects((list) => {
      const target = list.find((o) => o.id === id);
      const moving = target && !("w" in changes) && !("h" in changes);
      const dx = moving && "x" in changes ? changes.x - target.x : 0;
      const dy = moving && "y" in changes ? changes.y - target.y : 0;
      const kids = dx || dy ? descendants(list, id) : new Set();
      return list.map((o) => {
        if (o.id === id) return { ...o, ...changes };
        if (kids.has(o.id)) return { ...o, x: o.x + dx, y: o.y + dy };
        return o;
      });
    });
  // Several objects at once, as one undo step: { id: changes }.
  const updateMany = (changesById) =>
    setObjects((list) =>
      list.map((o) => (changesById[o.id] ? { ...o, ...changesById[o.id] } : o)),
    );
  // Move the selected objects (and what is attached to them); locked ones stay put.
  const moveSelected = (dx, dy) =>
    setObjects((list) => {
      const ids = new Set(
        selectedObjects.filter((o) => !o.locked).map((o) => o.id),
      );
      for (const id of [...ids]) descendants(list, id).forEach((k) => ids.add(k));
      return list.map((o) =>
        ids.has(o.id) ? { ...o, x: o.x + dx, y: o.y + dy } : o,
      );
    });
  // A new folder in the Scene list; the selected objects go into it.
  const newFolder = () => {
    const used = new Set((project.folders || []).map((f) => f.name));
    let n = (project.folders || []).length + 1;
    while (used.has(`Folder ${n}`)) n++;
    const folder = { id: newId(), name: `Folder ${n}` };
    const ids = new Set(selectedObjects.map((o) => o.id));
    setProject((p) => ({
      ...p,
      folders: [...(p.folders || []), folder],
      objects: p.objects.map((o) =>
        ids.has(o.id) ? { ...o, folder: folder.id } : o,
      ),
    }));
    setStatus(
      ids.size
        ? `Made ${folder.name} with ${ids.size} object${ids.size > 1 ? "s" : ""}. Double-click its name to rename it.`
        : `Made ${folder.name}. Drag objects onto it, then double-click its name to rename it.`,
    );
  };
  const insert = (o) => {
    setObjects((list) => [...list, o]);
    setSelectedId(o.id);
  };
  const move = (delta) =>
    setObjects((list) => {
      const i = list.findIndex((o) => o.id === selectedId);
      const j = i + delta;
      if (i < 0 || j < 0 || j >= list.length) return list;
      const copy = [...list];
      [copy[i], copy[j]] = [copy[j], copy[i]];
      return copy;
    });

  // ---- Full screen ---------------------------------------------------------
  // The stage (not the whole page) goes full screen, and the game scales to fill it.
  const viewport = useRef(null);
  const [fullscreen, setFullscreen] = useState(false);
  useEffect(() => {
    const changed = () =>
      setFullscreen(
        !!viewport.current && document.fullscreenElement === viewport.current,
      );
    document.addEventListener("fullscreenchange", changed);
    return () => document.removeEventListener("fullscreenchange", changed);
  }, []);
  const toggleFullscreen = () => {
    if (document.fullscreenElement)
      return document.exitFullscreen().catch(() => {});
    if (!playing) {
      setSelectedId(null);
      setActiveTab("scene");
      setPlaying(true);
    }
    // Must run inside the click / key press, or the browser refuses.
    viewport.current
      ?.requestFullscreen?.()
      .catch(() => setStatus("Full screen is not allowed here."));
  };

  const togglePlay = (e) => {
    e?.currentTarget.blur();
    setSelectedId(null);
    if (!playing) setActiveTab("scene"); // the game runs in the scene tab
    if (playing) audio.stopAll();
    if (playing && document.fullscreenElement)
      document.exitFullscreen().catch(() => {});
    setPlaying(!playing);
  };

  // Download the game as one HTML file (the exporter loads only when first used).
  const [exporting, setExporting] = useState(false);
  const exportGame = async () => {
    setExporting(true);
    try {
      const { downloadGame } = await import("./exportGame.js");
      const size = downloadGame(name.trim() || startName, project);
      setStatus(
        `Exported "${name.trim() || startName}.html" (${(size / 1_000_000).toFixed(1)} MB). Open it in any browser to play, or share the file.`,
      );
    } catch (err) {
      setStatus(`Error in export: ${err.message}`);
    } finally {
      setExporting(false);
    }
  };

  const exit = () => {
    audio.stopAll();
    onExit();
  };

  const remove = (targets = selectedObjects) => {
    if (!targets.length) return;
    const ids = new Set(targets.map((o) => o.id));
    // Objects attached to them stay where they are, no longer attached.
    setObjects((list) =>
      list
        .filter((o) => !ids.has(o.id))
        .map((o) => (ids.has(o.parent) ? { ...o, parent: null } : o)),
    );
    setSelection((s) => s.filter((id) => !ids.has(id)));
  };
  // "Player" becomes "Player 2", "Player 2" becomes "Player 3" (the next number not in use).
  const nextName = (name, used) => {
    const base = String(name).replace(/ \d+$/, "");
    if (!used.has(name)) return name; // e.g. pasting after a cut
    let n = 2;
    while (used.has(`${base} ${n}`)) n++;
    return `${base} ${n}`;
  };
  // Copies of the given objects, 20 px down and right, and selects the copies.
  // A copy attached to another copied object is attached to that object's copy.
  const duplicate = (sources = selectedObjects) => {
    if (!sources.length) return;
    const used = new Set(project.objects.map((o) => o.name));
    const ids = new Map(sources.map((o) => [o.id, newId()]));
    const copies = sources.map((o) => {
      const name = nextName(o.name, used);
      used.add(name);
      return {
        ...structuredClone(o),
        id: ids.get(o.id),
        name,
        x: o.x + 20,
        y: o.y + 20,
        parent: ids.get(o.parent) ?? o.parent,
      };
    });
    setObjects((list) => [...list, ...copies]);
    setSelection(copies.map((c) => c.id));
  };

  const onKey = (e) => {
    if (docsOpen) return;
    const typing = e.target.closest?.(
      "input, textarea, select, [contenteditable]",
    );
    const ctrl = e.ctrlKey || e.metaKey;
    const key = e.key.toLowerCase();
    if (e.altKey && e.key === "Enter") {
      e.preventDefault();
      return toggleFullscreen();
    }
    if (ctrl && e.key === "Enter") {
      e.preventDefault();
      return togglePlay();
    }
    if (typing || playing) return;

    const run = (fn) => {
      e.preventDefault();
      fn();
    };
    if (ctrl && key === "z" && !e.shiftKey) return run(undo);
    if (ctrl && (key === "y" || (key === "z" && e.shiftKey))) return run(redo);
    if (!onScene) return; // object shortcuts only act on the scene
    if (ctrl) {
      if (key === "a")
        return run(() =>
          setSelection(
            objects.filter((o) => !o.locked && !o.editorHidden).map((o) => o.id),
          ),
        );
      if (key === "d") return run(() => duplicate());
      if (key === "c" && selected)
        return run(() => {
          clipboard.current = structuredClone(selectedObjects);
        });
      const unlocked = selectedObjects.filter((o) => !o.locked);
      if (key === "x" && unlocked.length)
        return run(() => {
          clipboard.current = structuredClone(unlocked);
          remove(unlocked);
        });
      if (key === "v" && clipboard.current)
        return run(() => {
          duplicate(clipboard.current);
          clipboard.current = clipboard.current.map((o) => ({
            ...o,
            x: o.x + 20,
            y: o.y + 20,
          }));
        });
      if (e.key === "]") return run(() => move(1));
      if (e.key === "[") return run(() => move(-1));
      return;
    }
    if (e.key === "Delete" || e.key === "Backspace") {
      const locked = selectedObjects.filter((o) => o.locked);
      const free = selectedObjects.filter((o) => !o.locked);
      return run(() => {
        remove(free);
        if (locked.length)
          setStatus(
            `${locked.map((o) => o.name).join(", ")} ${locked.length > 1 ? "are" : "is"} locked. Unlock (🔒) to delete with the keyboard.`,
          );
      });
    }
    if (e.key === "Escape") return run(() => setSelectedId(null));
    const arrows = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
    };
    if (arrows[e.key] && selectedObjects.some((o) => !o.locked)) {
      const step = e.shiftKey ? 10 : 1;
      const [dx, dy] = arrows[e.key];
      return run(() => moveSelected(dx * step, dy * step));
    }
  };

  useEffect(() => {
    keys.current = onKey;
  });

  return (
    <div className={"editor" + hidden} style={panels.style}>
      <header className="topbar">
        <button
          onClick={exit}
          title="Back to the main menu (your work is already saved)"
        >
          <Menu size={16} aria-hidden="true" />
          Menu
        </button>
        <div className="brand">
          <input
            className="project-name"
            value={name}
            aria-label="Project name"
            onChange={(e) => setName(e.target.value)}
            onBlur={() => {
              renameProject(projectId, name);
              setName(name.trim() || startName);
            }}
            onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
          />
          <small className={saved ? "" : "error"}>
            {saved
              ? cloud.user
                ? {
                    syncing: "Saved · syncing to your account…",
                    synced: "Saved · synced to your account",
                    offline: "Saved in this browser · offline, will sync later",
                    error: "Saved in this browser · sync failed, retries after your next change",
                  }[cloud.status] ?? "Saved in this browser"
                : "Saved in this browser"
              : "Not saved: browser storage is full. Remove large images or sounds, or delete other projects."}
          </small>
        </div>
        <button
          disabled={playing}
          onClick={() => insert(newObject())}
          title="Add a box"
        >
          <Box size={16} aria-hidden="true" />
          Box
        </button>
        <AddUIMenu disabled={playing} onAdd={insert} />
        <button
          disabled={playing || !canUndo}
          onClick={undo}
          title="Undo (Ctrl+Z)"
          aria-label="Undo"
        >
          <Undo2 size={16} aria-hidden="true" />
        </button>
        <button
          disabled={playing || !canRedo}
          onClick={redo}
          title="Redo (Ctrl+Y)"
          aria-label="Redo"
        >
          <Redo2 size={16} aria-hidden="true" />
        </button>
        <button
          disabled={playing || !selected}
          onClick={() => duplicate()}
          title="Duplicate (Ctrl+D)"
        >
          <Copy size={16} aria-hidden="true" />
          Duplicate
        </button>
        <button
          disabled={playing || !selected}
          onClick={() => remove()}
          title="Delete (Delete key)"
        >
          <Trash size={16} aria-hidden="true" />
          Delete
        </button>
        <div
          className="panel-toggles"
          role="group"
          aria-label="Show or hide panels"
        >
          {[
            ["left", PanelLeft, "Scene and assets panel"],
            ["bottom", PanelBottom, "Output panel"],
            ["right", PanelRight, "Inspector panel"],
          ].map(([k, Icon, label]) => (
            <button
              key={k}
              className={panels.layout[k].open ? "on" : ""}
              onClick={() => panels.toggle(k)}
              title={(panels.layout[k].open ? "Hide " : "Show ") + label}
              aria-label={label}
              aria-pressed={panels.layout[k].open}
            >
              <Icon size={16} aria-hidden="true" />
            </button>
          ))}
        </div>
        <button
          onClick={exportGame}
          disabled={exporting}
          title="Download the game as one HTML file that plays in any browser"
        >
          <Download size={16} aria-hidden="true" />
          {exporting ? "Exporting…" : "Export"}
        </button>
        <button onClick={onDocs} title="How the engine and scripting work">
          <BookOpen size={16} aria-hidden="true" />
          Docs
        </button>
        <button
          onClick={(e) => {
            e.currentTarget.blur();
            toggleFullscreen();
          }}
          title="Play in full screen (Alt+Enter)"
          aria-label="Play in full screen"
        >
          <Maximize size={16} aria-hidden="true" />
        </button>
        <button
          className={playing ? "play stop" : "play"}
          onClick={togglePlay}
          title="Play / Stop (Ctrl+Enter)"
        >
          {playing ? (
            <>
              <Square size={16} aria-hidden="true" fill="currentColor" />
              Stop
            </>
          ) : (
            <>
              <Play size={16} aria-hidden="true" fill="currentColor" />
              Play
            </>
          )}
        </button>
      </header>

      <aside className="panel">
        <h2>Scene</h2>
        <div className="layer-buttons">
          <button
            disabled={playing || !selected}
            onClick={() => move(-1)}
            title="Draw further back (Ctrl+[)"
          >
            <SendToBack size={16} aria-hidden="true" />
            Back
          </button>
          <button
            disabled={playing || !selected}
            onClick={() => move(1)}
            title="Draw further in front (Ctrl+])"
          >
            <BringToFront size={16} aria-hidden="true" />
            Front
          </button>
          <button
            disabled={playing}
            onClick={newFolder}
            title={
              selection.length
                ? "New folder, with the selected objects in it"
                : "New folder (then drag objects onto it)"
            }
            aria-label="New folder"
          >
            <FolderPlus size={16} aria-hidden="true" />
          </button>
        </div>
        <SceneList
          objects={objects}
          folders={project.folders || []}
          selection={selectedObjects.map((o) => o.id)}
          playing={playing}
          setProject={setProject}
          setSelection={setSelection}
          onSelectOne={setSelectedId}
          onToggleSelect={toggleSelected}
          onUpdate={update}
          onOpenScript={openScript}
        />
        <AssetPanel
          project={project}
          setProject={setProject}
          audio={audio}
          disabled={playing}
        />
      </aside>

      <section className="center">
        <nav className="tabs" role="tablist">
          <button
            role="tab"
            aria-selected={onScene}
            className={onScene ? "tab active" : "tab"}
            onClick={() => showTab("scene")}
          >
            <Gamepad2 size={16} aria-hidden="true" />
            Scene
          </button>
          {tabObjects.map((o) => (
            <div
              key={o.id}
              role="tab"
              aria-selected={o.id === activeTab}
              className={o.id === activeTab ? "tab active" : "tab"}
              onMouseDown={(e) =>
                e.button === 1 && (e.preventDefault(), closeTab(o.id))
              }
            >
              <button
                onClick={() => showTab(o.id)}
                title={`Script of ${o.name} (middle-click to close)`}
              >
                <Braces size={14} className="tab-icon" aria-hidden="true" />
                {o.name}.js
              </button>
              <button
                className="tab-close"
                onClick={() => closeTab(o.id)}
                title="Close tab"
                aria-label="Close tab"
              >
                <X size={14} aria-hidden="true" />
              </button>
            </div>
          ))}
        </nav>
        <Stage
          project={project}
          audio={audio}
          selectedIds={selectedObjects.map((o) => o.id)}
          playing={playing}
          viewportRef={viewport}
          fullscreen={fullscreen}
          onFullscreen={toggleFullscreen}
          onSelect={setSelection}
          onChange={update}
          onChangeMany={updateMany}
          onStatus={setStatus}
        />
        {scriptObject && (
          <ScriptTab
            key={scriptObject.id}
            object={scriptObject}
            error={
              status.startsWith(`Error in ${scriptObject.name}:`)
                ? status.slice(9)
                : ""
            }
            onChange={(changes) => update(scriptObject.id, changes)}
            onShowInScene={() => {
              setSelectedId(scriptObject.id);
              setActiveTab("scene");
            }}
          />
        )}
      </section>

      <Inspector
        object={selected}
        selection={selectedObjects}
        folders={project.folders || []}
        onChangeMany={(changes) =>
          updateMany(
            Object.fromEntries(selectedObjects.map((o) => [o.id, changes])),
          )
        }
        assets={assets}
        worldDarkness={world.darkness}
        objects={objects}
        audio={audio}
        onChange={update}
        scriptInTab={!!selected && tabs.includes(selected.id)}
        onOpenScript={openScript}
      />

      <footer className="panel output">
        <h2>Output</h2>
        <p className={status.startsWith("Error") ? "error" : ""}>
          {status || "Press Play to run your game."}
        </p>
        {!playing && (
          <p>
            World gravity {world.gravity} · Click an object to edit it, drag to
            move it.
          </p>
        )}
      </footer>

      <Splitter name="left" {...panels} />
      <Splitter name="right" {...panels} />
      <Splitter name="bottom" {...panels} />
    </div>
  );
}
