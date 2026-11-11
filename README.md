# Duke–DKU Virtual Train

**Course:** Presence Lab

**Current Status:** Phase 1 — Vintage Train Interior Modeling

An immersive virtual train connecting Duke University and Duke Kunshan University.
The project uses Blender, Blender Python, and Three.js to develop an explorable
train interior whose windows will eventually become portals to virtual worlds.

Only the foundational carriage interior modeling is complete. The visual style
will continue to evolve, and interactive functionality has not yet been implemented.

## Phase 1

The editable vintage carriage includes a curved wooden ceiling, wood paneling,
rounded window openings, burgundy upholstered benches, wooden tables, brass
luggage racks, and preliminary warm lighting and materials.

- Clear interior: 11.20 m long × 2.80 m wide, with a maximum ceiling height of 2.70 m.
- Six repeating window modules per side: 12 windows and 12 booth bays in total.
- Each booth contains two opposing bench units and one table: 24 benches and 12 tables.
- A 1.00 m central aisle, with 0.90 m furniture zones on either side.
- Independently named window frames and modular, editable architectural components.

## Project Files

| Directory | Contents |
| --- | --- |
| `references/` | Architectural blueprint and visual reference images |
| `scripts/` | Parameterized Blender Python generator and environment test script |
| `models/` | Editable Blender source and Phase 1 notes |
| `exports/` | Three.js-compatible GLB and validation report |
| `renders/` | Perspective, side cutaway, and top-down preview images |

Main deliverables:

- [Editable Blender project](models/carriage_phase1.blend)
- [Blender modeling script](scripts/build_carriage_phase1.py)
- [Exported GLB](exports/carriage_phase1.glb)
- [Perspective preview](renders/carriage_perspective_preview.png)
- [Side preview](renders/carriage_side_preview.png)
- [Top preview](renders/carriage_top_preview.png)
- [Validation report](exports/carriage_phase1_validation.json)
- [Phase 1 notes and limitations](models/carriage_phase1_notes.md) (Chinese)

The model was generated and validated with Blender 4.5.3 LTS. Its `.blend` file
was reopened successfully, and its GLB was exported and imported successfully.
Browser integration and runtime performance have not yet been tested.
Side and top previews use temporary cutaways; the saved assets contain the full interior.
Procedural surface bump details are Blender-only; the GLB retains basic PBR materials.

Formal `.blend`, `.py`, `.glb`, and `.png` files are versioned directly in Git.
Automatic Blender backups, caches, logs, and generated smoke-test models are
ignored but are not deleted from the local workspace.

## Future Development

- Interactive window portals and connected virtual worlds
- Further visual style and material development
- Animated plants
- Immersive audiovisual experiences and spatial audio
- Three.js navigation, interaction, and rendering optimization

## Local interactive prototype

See [PROTOTYPE.md](PROTOTYPE.md) for startup commands, controls, scene configuration, panorama replacement, and asset notes. The browser prototype loads the existing GLB without changing modeling deliverables.
