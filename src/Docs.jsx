import { useEffect, useRef, useState } from 'react'
import { C, Code, Note, Table } from './DocBlocks.jsx'
import Markdown from './Markdown.jsx'
import animationDoc from '../docs/ANIMATION.md?raw'
import lightingDoc from '../docs/LIGHTING.md?raw'
import mapDoc from '../docs/MAP.md?raw'
import inventoryDoc from '../docs/INVENTORY.md?raw'
import { behaviors } from './engine/behaviors.js'
import { BUILTIN_SOUNDS } from './engine/audio.js'
import { WIDTH, HEIGHT } from './engine/renderer.js'
import { X } from 'lucide-react'
import Logo from './Logo.jsx'

// ---- the pages ----------------------------------------------------------------

const sections = [
  {
    id: 'start', title: 'Getting started',
    body: (
      <>
        <p>
          Wedom Engine makes 2D games in the browser. A game is a <b>scene</b> of objects. Each object is a box with a
          position and size that can show a color, an image or text. Objects come alive through <b>physics</b>,{' '}
          <b>preset scripts</b> and your own <b>custom scripts</b>.
        </p>
        <h3>Your first game in five steps</h3>
        <ol>
          <li>In the main menu, create a project with the <b>Demo platformer</b> template.</li>
          <li>Press <b>▶ Play</b>. Move with the arrow keys or A/D, jump with Space.</li>
          <li>Press <b>■ Stop</b>, click the yellow coin and change its color in the Inspector.</li>
          <li>Click the Player and change <b>jump</b> under <i>Platformer controls</i> to 800.</li>
          <li>Play again. Every change is saved automatically.</li>
        </ol>
        <h3>The editor</h3>
        <Table head={['Area', 'What it does']} rows={[
          ['Top bar', 'Project name, add / duplicate / delete objects, Play and Stop, ☰ Menu, ? Docs.'],
          ['Scene (left)', 'Every object, from back to front. Back / Front change which draws on top. The folder button groups objects into folders.'],
          ['World, Images, Sounds (left)', 'Gravity, background color, and the images and sounds your project uses.'],
          ['Stage (middle)', `Your level. The white frame is what the player sees at the start (${WIDTH}×${HEIGHT}). Scroll the mouse wheel to zoom, drag empty space (or right / middle-drag) to pan. Drag objects to move them; they snap to 10 px, hold Shift for 1 px.`],
          ['Tabs (above the stage)', '🎮 Scene is your level. Open an object\'s script in its own tab with ⤢ Open in tab in the Inspector, or double-click the object in the Scene list. Close tabs with × or a middle-click.'],
          ['Selected object', 'Drag the white squares to stretch it (snaps to 10 px, Shift for 1 px). Drag the round handle above it to rotate (15° steps, Shift for free).'],
          ['Panel edges', 'Drag the edge of any panel to resize it. Drag it almost shut, or double-click it, to hide the panel; drag or double-click the edge again to bring it back. ◧ ⬓ ◨ in the top bar show or hide the panels too.'],
          ['Zoom bar (bottom right)', '− / + zoom, the % button returns to 100%, Fit shows the whole game screen, ◎ centers the selected object.'],
          ['Inspector (right)', 'Everything about the selected object: look, texture, physics and scripts.'],
          ['Output (bottom)', 'Game status while playing, your game.vars values, and script errors.'],
        ]} />
        <h3>Folders</h3>
        <p>Folders keep the Scene list tidy: put the level in one, enemies in another, the menu and HUD in a third.
          They only organize the list. The game ignores them, and what draws on top is still set with Back / Front.</p>
        <Table head={['To…', 'Do this']} rows={[
          ['Make a folder', 'Select objects (Shift+click for several), then click the folder button next to Back / Front. They go straight in. With nothing selected you get an empty folder.'],
          ['Rename it', 'Double-click its name, type, press Enter.'],
          ['Move objects in or out', 'Drag rows onto a folder (dragging a selected row moves the whole selection), or onto the "Drop here" box to take them out. The folder setting in the Inspector does the same.'],
          ['Open or close it', 'Click the arrow next to it.'],
          ['Select everything in it', 'Click its name (Shift+click adds to the selection). Then drag, align or change them all at once.'],
          ['Hide or lock all of it', 'The eye and lock on the folder row apply to everything inside.'],
          ['Remove it', 'The bin on the folder row. Its objects are kept, outside any folder.'],
        ]} />
        <h3>Keyboard shortcuts</h3>
        <Table head={['Keys', 'Action']} rows={[
          ['Shift+click (or Ctrl+click)', 'Add an object to the selection, or take it out. Works in the scene and the Scene list.'],
          ['Shift+drag on empty space', 'Draw a box: everything it touches is added to the selection'],
          ['Ctrl+A', 'Select all (except locked and editor-hidden objects)'],
          ['Delete / Backspace', 'Delete the selected objects (locked ones are kept)'],
          ['Ctrl+Z', 'Undo'],
          ['Ctrl+Y or Ctrl+Shift+Z', 'Redo'],
          ['Ctrl+D', 'Duplicate the selected objects'],
          ['Ctrl+C / Ctrl+X / Ctrl+V', 'Copy, cut, paste objects (paste again for more copies)'],
          ['Arrow keys', 'Nudge the selected objects 1 px (with Shift: 10 px)'],
          ['Ctrl+[ / Ctrl+]', 'Send the selected object back / bring it forward'],
          ['Escape', 'Deselect'],
          ['Ctrl+Enter', 'Play / Stop'],
          ['Alt+Enter', 'Play in full screen (Esc leaves full screen, the game keeps running)'],
        ]} />
        <p>With several objects selected, dragging any of them moves them all, and the Inspector changes their tag, color,
          body and other shared settings together, or lines them up with the align buttons.</p>
        <p>Shortcuts are off while you type in a field or the script box, and while the game is playing (except Ctrl+Enter).</p>
        <Note>Projects are saved in this browser, with room for about 100 MB of projects, images and sounds. Sign in with Google in the main menu to also keep them in your account: they sync to every computer you sign in on, and a cloud icon on each card shows whether it is backed up. If the same project was changed on two computers, both versions are kept. Signed out, clearing the browser's site data deletes projects, so export games you want to keep.</Note>
      </>
    ),
  },
  {
    id: 'objects', title: 'Objects',
    body: (
      <>
        <p>Every object has these fields. All of them can also be read and changed from scripts while the game runs.</p>
        <Table head={['Field', 'Meaning']} rows={[
          ['name', 'A label for you. Scripts can find it with game.byName().'],
          ['tag', 'A group name such as player, enemy, solid or coin. Scripts and presets find objects by tag.'],
          ['x, y', 'Top-left corner in pixels. x grows to the right, y grows downward.'],
          ['w, h', 'Width and height in pixels.'],
          ['angle', 'Rotation in degrees (looks only: collisions stay box-shaped).'],
          ['color', 'Fill color, or text color for text objects.'],
          ['opacity', '0 is invisible, 1 is solid.'],
          ['text, fontSize', 'Show text instead of a box. See Text, banners and buttons for the rest.'],
          ['hidden', 'Not drawn (it still collides). Tick hidden at start, or set self.hidden in a script.'],
        ]} />
        <h3>Anchoring</h3>
        <p>The <b>Anchor</b> section of the Inspector controls how an object is held in place.</p>
        <Table head={['Setting', 'What it does']} rows={[
          ['lock in editor', 'The object cannot be picked, moved or stretched in the scene, so backgrounds and floors stay put while you work. Select it in the Scene list (🔒 toggles it there too). Locked objects ignore the arrow keys and the Delete key.'],
          ['eye (Scene list)', 'Hides the object in the editor only, to see or click what is behind it. It still shows in the game.'],
          ['pin to screen', 'For HUD: score, health bars, buttons. x and y become a place on the game screen (inside the white frame), the camera never moves it, it always draws on top and it does not collide.'],
          ['attach to', 'Follow another object (its parent), keeping the distance it has now: a hat on the player, a light on a car. Moving the parent in the scene moves it too. If the parent is destroyed, so is the child.'],
          ['rotate with parent', 'Also turn when the parent turns, swinging around the parent\'s pivot.'],
          ['pivot', 'The point the object rotates around: pick one of the 9 squares, or type 0 to 1 values (0.5, 0.5 is the center; 0.5, 1 is the bottom middle).'],
        ]} />
        <Code>{`
// A pinned HUD button
function update(self, game) {
  self.opacity = self.mouseOver() ? 1 : 0.7
  if (self.clicked()) game.restart()
}`}</Code>
        <Code>{`
// Attach and detach from scripts: carry whatever you touch, drop it with G
function update(self, game) {
  const box = self.touches('crate')
  if (box && !self.carrying) { game.attach(box, self); self.carrying = box }
  if (self.carrying && game.input.pressed('KeyG')) { game.detach(self.carrying); self.carrying = null }
}`}</Code>
        <Note>Tags are the main way objects find each other. Give every floor and wall the same tag (the demo uses <C>solid</C>) and every enemy <C>enemy</C>.</Note>
      </>
    ),
  },
  {
    id: 'ui', title: 'Text, banners and buttons',
    body: (
      <>
        <p>Click <b>UI</b> in the top bar to add ready-made things to the screen. They are pinned to the screen, so the
          camera never moves them; untick <b>pin to screen</b> to place them in the world instead.</p>
        <Table head={['Item', 'What you get']} rows={[
          ['Text', 'A line of white text.'],
          ['Banner', 'Big bold text on a rounded box with an outline: titles, "Level 1", "Game over".'],
          ['Button', 'A box that lights up under the mouse, darkens when pressed and runs an action when clicked.'],
          ['Score display', 'The text "Score: {score}", which shows game.vars.score and updates itself.'],
          ['Panel', 'An empty rounded box to put text and buttons on, like a menu or dialog.'],
        ]} />
        <h3>The Text and UI settings</h3>
        <Table head={['Setting', 'What it does']} rows={[
          ['text', 'What it says. Write {name} to show game.vars.name, for example "Coins: {coins}". Press Enter for more lines.'],
          ['color', 'The text color.'],
          ['font size, bold, align', 'How the text looks, and whether it sits left, centered or right in the box.'],
          ['background', 'Draws a box behind the text (a banner). Text in a box wraps to fit its width.'],
          ['border, corner radius', 'An outline around the box, and how round its corners are.'],
          ['button', 'Lighter while the mouse is over it, darker while pressed, and the mouse turns into a hand.'],
        ]} />
        <h3>Making a button do something</h3>
        <p>The easy way: the <b>Button action</b> preset (new buttons already have one). Pick an action:</p>
        <Table head={['Action', 'What happens']} rows={[
          ['add to variable / set variable', 'Changes game.vars[variable] by or to amount. A Score display shows it straight away.'],
          ['show / hide / toggle object', 'Shows or hides the object named in target object. Tick hidden at start on a banner, then show it with a button.'],
          ['restart game', 'Starts the game again from the beginning.'],
          ['start game', 'Makes a start screen: the game waits, paused, until this is clicked. Then it hides the button and every object tagged menu tag (menu by default) and the game begins.'],
        ]} />
        <p>Click sound plays a sound on every click (empty for none). For anything else, write <C>onClick</C> in the button's script:</p>
        <Code>{`
function onClick(self, game) {
  game.sound.play('blip')
  game.vars.lives = 3
  game.byName('Game over').hidden = true
  game.restart()
}`}</Code>
        <p>Only the topmost object under the mouse gets the click, so a button on a panel does not also click the panel.
          Objects on the screen (pinned) come before objects in the world.</p>
        <h3>A start screen</h3>
        <p>Click <b>UI</b> and pick <b>Start screen</b>. It adds a dark backdrop, a title and a Start button, all tagged
          <C>menu</C>. When you press Play the game waits on that screen: nothing moves and keys do nothing until the button is
          clicked. Then the menu disappears and the game begins. Restarting shows it again.</p>
        <ul>
          <li>Change the title's text, and the button's text and colors, like any other object.</li>
          <li>The backdrop starts hidden <i>in the editor only</i> (the eye in the Scene list) so you can see your level. It still shows in the game.</li>
          <li>Any button can do it: give it a <b>Button action</b> with action <i>start game</i>. Tag the things it should hide with its menu tag.</li>
          <li>From a script: <C>game.pause()</C> and <C>game.resume()</C>. Screen (pinned) objects keep running while paused, so a pause menu works too.</li>
        </ul>
        <h3>Changing text from a script</h3>
        <Code>{`
// A countdown banner
function update(self, game) {
  const left = Math.max(0, 30 - Math.floor(game.time))
  self.text = 'Time: ' + left
  self.background = left < 10 ? '#a83232' : '#2b3550'
}`}</Code>
        <Note>Start a game-over banner hidden: tick <b>hidden at start</b> (it shows faded in the editor), then show it with a
          button's Button action, or with <C>game.byName('Game over').hidden = false</C> when the player loses.</Note>
      </>
    ),
  },
  {
    id: 'textures', title: 'Textures and sprites',
    body: (
      <>
        <p>Import images with <b>＋ Import images</b> in the left panel, then pick one in the Inspector under <b>Texture</b>.
          The image is stretched to the object's size unless you choose otherwise.</p>
        <Table head={['Setting', 'What it does']} rows={[
          ['pixel art', '(World) Keeps small images sharp when scaled up. Turn it off for smooth, painted art.'],
          ['flipX', 'Mirror the image. Movement presets flip it automatically to face the way they move.'],
          ['tile', 'Repeat the image across the object instead of stretching it: good for ground and walls.'],
          ['tileScale', 'How big each tile is drawn. 2 makes a 16 px tile 32 px.'],
          ['frames', 'For a sprite sheet: how many equal frames sit side by side in one row.'],
          ['fps', 'Frames per second to play the animation. 0 lets a script choose self.frame.'],
        ]} />
        <h3>Built-in characters</h3>
        <p>Objects without an image don't have to be plain boxes. With <b>look</b> on <i>Auto</i>, an object tagged
          <C>player</C> is drawn as a pixel-art <b>hero</b> and one tagged <C>enemy</C> as a <b>slime</b>. Click any picture
          under <b>Texture</b> in the Inspector to use that character with any tag, or <i>Plain box</i> to turn it off. The
          object's color tints the character (the hero's shirt, the knight's plume, the slime's body, the bat's wings).</p>
        <p>They animate by themselves from what the object is doing:</p>
        <Table head={['Character', 'Animation']} rows={[
          ['hero, heroine, knight, ninja, robot', 'Stand and blink, run when moving sideways, tuck their legs in the air (dynamic bodies). They face where flipX says: the movement presets set it. Good players, or enemies with Patrol.'],
          ['slime, frog', 'Squish or crouch slowly, faster while moving; the frog leaps while in the air. Good enemies.'],
          ['bat, ghost', 'Flap or ripple all the time. Pair well with the Follow preset and gravity scale 0.'],
        ]} />
        <p>Choosing an image replaces the character. Scripts can switch it too: <C>self.look = 'bat'</C>.</p>
        <h3>Drawing your own</h3>
        <p>Click <b>New drawing</b> under Images to draw a character, weapon or item pixel by pixel. Pick a size (32×32 is a
          good start), choose colors from the palette and draw. Right-click erases.</p>
        <Table head={['Tool', 'Key', 'What it does']} rows={[
          ['Pencil', 'B', 'Draw pixels. Drag for a line of them.'],
          ['Eraser', 'E', 'Make pixels clear (see-through).'],
          ['Fill', 'G', 'Color an area of touching pixels of the same color.'],
          ['Line, Rectangle', 'L, R', 'Drag from one corner to the other.'],
          ['Pick color', 'I', 'Take the color of a pixel in the drawing.'],
          ['Mirror', 'M', 'Everything you draw on one half appears on the other: handy for faces and bodies.'],
          ['Onion skin', 'O', 'Shows the frame before faintly, so the next frame lines up.'],
        ]} />
        <p><b>Save</b> (Ctrl+S) adds the drawing to Images; pick it under Texture like any image. Click the pencil next to a
          drawing to change it later.</p>
        <Note>Frames, named animations (idle, walk, jump...), weapons that swing and sprite sheets are explained in <b>Animation</b>, the next section.</Note>
        <Note>Browser storage holds about 100 MB for all projects together; the main menu shows how much is used. Small images still keep the editor and exported games fast.</Note>
      </>
    ),
  },
  {
    id: 'animation', title: 'Animation',
    // The same text as docs/ANIMATION.md in the repository: edit that file to change both.
    body: <Markdown source={animationDoc} />,
  },
  {
    id: 'lighting', title: 'Lighting',
    // The same text as docs/LIGHTING.md in the repository: edit that file to change both.
    body: <Markdown source={lightingDoc} />,
  },
  {
    id: 'maps', title: 'Maps',
    // The same text as docs/MAP.md in the repository: edit that file to change both.
    body: <Markdown source={mapDoc} />,
  },
  {
    id: 'inventory', title: 'Inventory',
    // The same text as docs/INVENTORY.md in the repository: edit that file to change both.
    body: <Markdown source={inventoryDoc} />,
  },
  {
    id: 'physics', title: 'Physics',
    body: (
      <>
        <p>Pick a <b>body</b> type in the Inspector to make an object part of physics. Collisions use the object's box.</p>
        <Table head={['Body', 'Use it for']} rows={[
          ['none', 'Decorations, text, pickups you check with touches(). No physics at all.'],
          ['static', 'Floors, walls, platforms. Never moves; other bodies are blocked by it.'],
          ['kinematic', 'Moving platforms and doors. Moves only by its own vx / vy, ignores gravity, carries what stands on it.'],
          ['dynamic', 'Players, enemies, crates. Falls with gravity and is blocked by every other solid body.'],
        ]} />
        <h3>Body settings</h3>
        <Table head={['Field', 'Meaning']} rows={[
          ['vx, vy', 'Velocity in pixels per second. Physics moves the object by this every frame.'],
          ['gravityScale', '1 = normal, 0 = floats (top-down games), 2 = falls twice as fast.'],
          ['bounce', '0 = stops dead, 1 = bounces back at full speed.'],
          ['friction', 'How quickly it slows down while standing on something (0 to 1).'],
          ['sensor', 'Detects touches but blocks nothing: triggers, checkpoints, goal zones.'],
          ['grounded', '(read only) true while standing on something.'],
          ['ground', '(read only) the object it is standing on, or null.'],
        ]} />
        <p>World gravity is set in the left panel (default 1200 px/s²) and can be changed by scripts through <C>game.world.gravity</C>.</p>
        <h3>Moving with physics</h3>
        <p>For bodies, set velocity instead of changing x and y, so walls stop you:</p>
        <Code>{`
function update(self, game, dt) {
  const i = game.input
  self.vx = (i.down('ArrowRight') - i.down('ArrowLeft')) * 200
  if (self.grounded && i.pressed('Space')) self.vy = -550
}`}</Code>
        <h3>A moving platform</h3>
        <Code>{`
// body: kinematic
function update(self, game, dt) {
  self.vx = Math.sin(game.time) * 120   // slides left and right
}`}</Code>
        <Note>Very fast, very thin objects can pass through each other in one frame. Keep walls at least 16 px thick.</Note>
      </>
    ),
  },
  {
    id: 'sound', title: 'Sound',
    body: (
      <>
        <p>Every project has built-in retro sounds, made by the engine with no files needed:</p>
        <p className="doc-chips">{Object.keys(BUILTIN_SOUNDS).map((s) => <C key={s}>{s}</C>)}</p>
        <p>Import your own (mp3, wav, ogg) with <b>＋ Import sounds</b>. Use the name shown in the Sounds panel;
          rename it there. An imported sound with the same name as a built-in one replaces it.</p>
        <Code>{`
game.sound.play('coin')
game.sound.play('jump', { volume: 0.5 })           // 0 to 1
game.sound.play('shoot', { pitch: 1.5 })           // higher and faster
game.sound.play('hit', { pitch: 0.9 + Math.random() * 0.2 })  // a little different each time

const engine = game.sound.play('motor', { loop: true })
engine.stop()                                      // stop that one sound

game.sound.music('theme', { volume: 0.4 })         // loops; replaces the previous music
game.sound.music(null)                             // stop the music
game.sound.stopAll()`}</Code>
        <Note>Play a sound when something happens, not on every frame. Inside update(), wrap it in a check such as
          <C>if (game.input.pressed('Space'))</C>, otherwise it plays 60 times a second.</Note>
      </>
    ),
  },
  {
    id: 'presets', title: 'Preset scripts',
    body: (
      <>
        <p>Presets are ready-made behaviors. Add them under <b>Preset scripts</b> in the Inspector and change their options.
          An object can have several presets plus a custom script; they all run every frame, presets first.</p>
        {Object.entries(behaviors).map(([type, p]) => (
          <div className="doc-preset" key={type}>
            <h4>{p.label}</h4>
            <p>{p.description}</p>
            <p className="doc-chips">
              {Object.entries(p.options).map(([k, v]) => <C key={k}>{k}: {JSON.stringify(v)}</C>)}
            </p>
          </div>
        ))}
        <h3>Two players</h3>
        <p>Platformer and Top-down controls listen to <b>arrows + WASD</b> by default, so two players with the same preset
          move together. Set <b>controls</b> to <i>WASD</i> on one and <i>arrows</i> on the other. The Inspector warns when two
          objects share keys and offers a one-click split. WASD jumps with W or Space, arrows with Up.</p>
        <h3>Presets from scripts</h3>
        <p>Spawned objects can use presets too, by type name:</p>
        <Code>{`
game.spawn({
  x: 100, y: 0, w: 24, h: 24, color: '#ffd166',
  behaviors: [{ type: 'collectible', score: 5 }, { type: 'bob' }],
})`}</Code>
      </>
    ),
  },
  {
    id: 'scripts', title: 'Writing scripts',
    body: (
      <>
        <p>Select an object and write JavaScript in its <b>Custom script</b> box. A script is made of up to three functions,
          which the engine calls for you. You only write the ones you need.</p>
        <Code>{`
// Once, when the game starts (or restarts).
function start(self, game) {
  self.health = 3
}

// 60 times a second. dt is the time since the last call, in seconds (1/60).
function update(self, game, dt) {
  self.x += 100 * dt        // 100 pixels per second
}

// When this object starts touching another physics body.
function onCollide(self, other, game) {
  if (other.tag === 'enemy') self.health -= 1
}

// When this object is clicked (buttons).
function onClick(self, game) {
  game.restart()
}`}</Code>
        <Table head={['Name', 'What it is']} rows={[
          ['self', 'The object this script belongs to.'],
          ['game', 'Everything else: input, sound, other objects, camera, shared values.'],
          ['dt', 'Seconds since the last update. Multiply speeds by dt so games run the same everywhere.'],
          ['other', 'In onCollide: the object that was touched.'],
        ]} />
        <h3>Your own values</h3>
        <p>You can add any field to <C>self</C> (like <C>self.health</C> above) and it stays for the whole game.
          Variables at the top of a script also work, and each object gets its own copy:</p>
        <Code>{`
let timer = 0

function update(self, game, dt) {
  timer += dt
  if (timer > 2) {
    timer = 0
    self.color = self.color === '#ff0000' ? '#0000ff' : '#ff0000'
  }
}`}</Code>
        <h3>Each frame, in order</h3>
        <ol>
          <li>Clicks: the topmost clicked object runs its Button action and <C>onClick</C>.</li>
          <li>Every object's presets, then its custom <C>update</C>, in Scene list order.</li>
          <li>Physics moves bodies and resolves collisions.</li>
          <li><C>onCollide</C> runs for contacts that just started.</li>
          <li>Sprite animations advance, destroyed objects are removed.</li>
        </ol>
        <h3>Autocomplete</h3>
        <p>In the script box, type <C>self.</C> or <C>game.</C> to list what you can use. Type <C>update</C> and press Enter
          to insert the function. Ctrl+Space opens suggestions at any time.</p>
      </>
    ),
  },
  {
    id: 'input', title: 'Keyboard and mouse',
    body: (
      <>
        <Table head={['Code', 'Meaning']} rows={[
          ["game.input.down('KeyA')", 'true every frame while the key is held. Use for moving.'],
          ["game.input.pressed('Space')", 'true only on the frame the key went down. Use for jumping, shooting, menus.'],
          ['game.input.mouse.x / .y', 'Mouse position in the game world (camera included).'],
          ['game.input.mouse.screenX / .screenY', 'Mouse position on the game screen, ignoring the camera (for pinned HUD objects).'],
          ['game.input.mouse.down', 'true while the mouse button is held.'],
          ['game.input.mouse.clicked', 'true only on the frame the button was pressed.'],
        ]} />
        <h3>Key names</h3>
        <Table head={['Keys', 'Names']} rows={[
          ['Letters', 'KeyA … KeyZ'],
          ['Numbers', 'Digit0 … Digit9'],
          ['Arrows', 'ArrowUp, ArrowDown, ArrowLeft, ArrowRight'],
          ['Others', 'Space, Enter, Escape, ShiftLeft, ControlLeft, Tab'],
        ]} />
        <p>A handy trick: <C>true - false</C> is 1 in JavaScript, so this gives -1, 0 or 1:</p>
        <Code>{`const dir = game.input.down('KeyD') - game.input.down('KeyA')`}</Code>
        <Code>{`
// Turn to face the mouse and shoot on click
function update(self, game, dt) {
  const m = game.input.mouse
  const cx = self.x + self.w / 2, cy = self.y + self.h / 2
  self.angle = Math.atan2(m.y - cy, m.x - cx) * 180 / Math.PI
  if (m.clicked) game.sound.play('shoot')
}`}</Code>
      </>
    ),
  },
  {
    id: 'api', title: 'Script reference',
    body: (
      <>
        <h3>self</h3>
        <Table head={['Name', 'Meaning']} rows={[
          ['x, y, w, h, angle', 'Position, size, rotation'],
          ['color, opacity, text, fontSize, hidden', 'Looks'],
          ['name, tag', 'Labels'],
          ['vx, vy', 'Velocity in px/s'],
          ['body, gravityScale, bounce, friction, sensor', 'Physics settings (see Physics)'],
          ['grounded, ground', 'Standing on something, and what'],
          ['frame, frames, fps, flipX', 'Sprite animation'],
          ['pinned, parent, parentRotate, pivotX, pivotY', 'Anchoring (see Objects)'],
          ['mouseOver(), clicked()', 'Is the mouse over it / was it clicked this frame (works for pinned HUD objects too)'],
          ['touches(tag)', 'An object with that tag that overlaps or presses against this one, or undefined'],
          ['touching()', 'Every object overlapping or pressing against this one'],
        ]} />
        <h3>game</h3>
        <Table head={['Name', 'Meaning']} rows={[
          ['find(tag)', 'First object with the tag'],
          ['findAll(tag)', 'Every object with the tag (an array)'],
          ['byName(name)', 'Object with that name'],
          ['spawn({ ... })', 'Create an object from any fields, including script and behaviors. Returns it.'],
          ['destroy(object)', 'Remove an object at the end of this frame'],
          ['restart()', 'Start the game over from the scene as you built it'],
          ['pause(), resume(), paused', 'Freeze the game (only screen/pinned objects keep running, so menus work) and carry on. A scene with a start game button starts paused.'],
          ['attach(child, parent, rotate)', 'Make child follow parent from where it is now'],
          ['detach(child)', 'Stop following'],
          ['vars', 'An object for shared values, e.g. game.vars.score. Shown in Output while playing.'],
          ['time', 'Seconds since the game started'],
          ['camera.x, camera.y', 'Top-left of the visible area in the world. Change it to scroll.'],
          ['screen.width, screen.height', `Size of the visible area (${WIDTH}×${HEIGHT})`],
          ['world.gravity', 'Gravity strength in px/s²'],
          ['objects', 'Every object in the game'],
          ['input', 'Keyboard and mouse (see Keyboard and mouse)'],
          ['sound', 'play, music, stopAll (see Sound)'],
        ]} />
      </>
    ),
  },
  {
    id: 'recipes', title: 'Recipes',
    body: (
      <>
        <h3>Score display</h3>
        <p>Add a text object with this script. Collectibles add to <C>game.vars.score</C>.</p>
        <Code>{`
function update(self, game) {
  self.text = 'Score: ' + (game.vars.score || 0)
}`}</Code>
        <h3>Stomp enemies, get hurt from the side</h3>
        <Code>{`
// On the player (dynamic body, Platformer controls)
function start(self) { self.lives = 3 }

function onCollide(self, other, game) {
  if (other.tag !== 'enemy') return
  const fromAbove = self.y + self.h <= other.y + 4
  if (fromAbove) {
    game.destroy(other)
    self.vy = -400                      // bounce off
    game.sound.play('hit')
  } else {
    self.lives -= 1
    game.sound.play('lose')
    if (self.lives <= 0) game.restart()
  }
}`}</Code>
        <h3>Goal flag that ends the level</h3>
        <Code>{`
// On a flag object (body: static, sensor: on). Needs a text object named Message.
function onCollide(self, other, game) {
  if (other.tag !== 'player') return
  game.sound.play('powerup')
  game.vars.won = true
  game.byName('Message').text = 'You win!'
}`}</Code>
        <h3>Countdown timer</h3>
        <Code>{`
// On a text object
function start(self, game) { game.vars.timeLeft = 30 }

function update(self, game, dt) {
  game.vars.timeLeft -= dt
  self.text = 'Time: ' + Math.ceil(game.vars.timeLeft)
  if (game.vars.timeLeft <= 0) game.restart()
}`}</Code>
        <h3>Enemy spawner</h3>
        <Code>{`
let wait = 0

function update(self, game, dt) {
  wait -= dt
  if (wait > 0) return
  wait = 2
  game.spawn({
    name: 'Bat', tag: 'enemy', x: self.x, y: self.y, w: 28, h: 20, color: '#a05cd6',
    behaviors: [{ type: 'follow', targetTag: 'player', speed: 80 }, { type: 'hazard' }],
  })
}`}</Code>
        <h3>Camera that only scrolls sideways</h3>
        <Code>{`
// On the player
function update(self, game, dt) {
  const target = self.x + self.w / 2 - game.screen.width / 2
  game.camera.x += (Math.max(0, target) - game.camera.x) * 5 * dt
}`}</Code>
        <h3>Flash when hit</h3>
        <Code>{`
function onCollide(self, other, game) {
  if (other.tag === 'enemy') self.flash = 0.5
}

function update(self, game, dt) {
  if (self.flash > 0) {
    self.flash -= dt
    self.opacity = Math.floor(self.flash * 20) % 2 ? 0.3 : 1
  } else {
    self.opacity = 1
  }
}`}</Code>
      </>
    ),
  },
  {
    id: 'export', title: 'Sharing your game',
    body: (
      <>
        <p>Click <b>⬇ Export</b> in the editor's top bar (or <b>Export</b> on a project in the main menu) to download your
          game as <b>one HTML file</b>. Everything is inside it: the engine, your objects, scripts, images and sounds.</p>
        <ul>
          <li>Double-click the file to play it in any modern browser, even with no internet.</li>
          <li>Share it like any file, or upload it to a site that hosts HTML games.</li>
          <li>Players see a start screen with your project name and click <b>▶ Play</b> (browsers only allow sound after a click).</li>
          <li>The game fills the browser window, keeping its shape. Alt+Enter or the ⛶ button switches to full screen.</li>
        </ul>
        <Note>The file is about 0.6 MB plus your images and sounds. Export again after changes: the file is a snapshot.</Note>
      </>
    ),
  },
  {
    id: 'trouble', title: 'Fixing problems',
    body: (
      <>
        <Table head={['Problem', 'Try this']} rows={[
          ['Red error in Output', 'It names the object and the problem. That object\'s script stops until you press Play again; fix it and replay.'],
          ['"game is not defined"', 'Code must be inside start, update, onCollide or onClick, where game is passed in.'],
          ['Player falls through the floor', 'Give the floor a body: static. Objects with body none are not solid.'],
          ['Player cannot move', 'If it has a body, set vx / vy instead of x / y, and check it is not stuck inside another body.'],
          ['onCollide never runs', 'Both objects need a body (not none). For things without bodies, check self.touches(tag) in update.'],
          ['Sound plays non-stop', 'It is in update without a check. Use input.pressed or a flag so it runs once.'],
          ['Image looks blurry', 'Turn on "pixel art" in World.'],
          ['"Not saved" in the top bar', 'Storage is full (about 100 MB, or less when the disk is nearly full). Delete unused images and sounds, or projects in the main menu.'],
        ]} />
      </>
    ),
  },
]

// ---- the page ----------------------------------------------------------------

export default function Docs({ onClose }) {
  const [current, setCurrent] = useState(sections[0].id)
  const main = useRef(null)

  useEffect(() => {
    const key = (e) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [onClose])

  // Highlight the section being read in the side menu.
  const scrolled = () => {
    const top = main.current.getBoundingClientRect().top
    let seen = sections[0].id
    for (const s of sections) {
      if (document.getElementById(`doc-${s.id}`).getBoundingClientRect().top - top < 80) seen = s.id
    }
    setCurrent(seen)
  }

  const go = (id) => document.getElementById(`doc-${id}`).scrollIntoView({ behavior: 'smooth' })

  return (
    <div className="docs" role="dialog" aria-label="Documentation">
      <nav className="docs-nav">
        <div className="docs-title">
          <strong><Logo size={22} />Docs</strong>
          <button onClick={onClose} title="Close (Esc)" aria-label="Close docs"><X size={16} aria-hidden="true" /></button>
        </div>
        {sections.map((s) => (
          <button key={s.id} className={current === s.id ? 'active' : ''} onClick={() => go(s.id)}>{s.title}</button>
        ))}
      </nav>
      <main className="docs-main" ref={main} onScroll={scrolled}>
        <div className="docs-content">
          {sections.map((s) => (
            <section key={s.id} id={`doc-${s.id}`}>
              <h2>{s.title}</h2>
              {s.body}
            </section>
          ))}
        </div>
      </main>
    </div>
  )
}
