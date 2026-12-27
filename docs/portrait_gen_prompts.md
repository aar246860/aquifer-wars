# 頭像參考圖的生圖 Prompt

由 `python scripts/portraits/prompts.py` 產生；角色描述在 `scripts/portraits/subjects.json`。參考圖存於 `assets/art-ref/portraits/<代號>.png`（只留在本機，不進 Git），要重畫某張就刪掉它，再執行 `python scripts/portraits/prompts.py generate <代號>`。

## 理論解析解派

### 微元探針（`probe`）

```text
Create a clean, production-grade 4-view orthographic character bust turnaround sheet for 3D modeling reference in a dark cinematic hydrogeology RTS game.
- Layout & Camera (CRITICAL for OpenCV calibration): 16:9 horizontal sheet showing EXACTLY 4 aligned chest-up views side-by-side from left to right: [1. Direct Front 0°] [2. Three-Quarter 45°] [3. True Side Profile 90°] [4. Direct Back 180°]. Strict eye-level orthographic projection (ZERO camera tilt, ZERO low-angle distortion). All 4 views MUST align horizontally on the exact same crown, eye-line, chin, and shoulder heights, with generous empty spacing and zero overlap.
- Subject & Modular Parts: Survey worker of the Analytical faction (oxidized brass and dark blue-slate stone plates, cyan-gold glow). Low, flat-topped octagonal skullcap of slate with a brass rim; the whole upper face is ONE large round optical lens with a stepped graduated brass focusing ring, glowing cyan with a gold inner ring; two small flip-up magnifier plates hinged above the brow; angular slate half-mask over mouth and jaw with a pointed plumb-bob shaped brass vent; short plain slate collar with a brass measuring tape edge; one short coiled brass antenna behind the left ear. No crest, no exposed skin. Compact, small-shouldered silhouette.
- Art Style & Lighting: Razor-sharp 2.5D stylized dark sci-fi concept art with bold angular planes (clear Asaro facial/armor planes), clean 2–3 step hard-edge cel shading (zero soft rubbery gradients), hue-shifted cool slate shadows, crisp faction rim light, subtle weathered metal/mineral brush grit. Use even, readable studio lighting so NO structural seams, collars, visors, or jaw joints are lost in pitch-black shadows.
- Background: Completely uniform solid dark slate (#0D131A) for clean binary silhouette masking. NO text, NO labels, NO guide lines, NO UI frame, NO watermark, NO props blocking the face/neck.
```

### Theis 尖兵（`theis`）

```text
Create a clean, production-grade 4-view orthographic character bust turnaround sheet for 3D modeling reference in a dark cinematic hydrogeology RTS game.
- Layout & Camera (CRITICAL for OpenCV calibration): 16:9 horizontal sheet showing EXACTLY 4 aligned chest-up views side-by-side from left to right: [1. Direct Front 0°] [2. Three-Quarter 45°] [3. True Side Profile 90°] [4. Direct Back 180°]. Strict eye-level orthographic projection (ZERO camera tilt, ZERO low-angle distortion). All 4 views MUST align horizontally on the exact same crown, eye-line, chin, and shoulder heights, with generous empty spacing and zero overlap.
- Subject & Modular Parts: Front-line beam infantry of the Analytical faction. Fully closed angular helmet of oxidized brass over dark blue-slate stone plates: a tall narrow keel crest running front to back like a logarithmic curve, a single vertical slit visor glowing cyan-gold split by a brass caliper bridge down the nose line, faceted cheek plates with stepped vernier notches, a high stand-up slate collar with brass edge trim, and one short harmonic prism module mounted on the left temple only. No exposed skin.
- Art Style & Lighting: Razor-sharp 2.5D stylized dark sci-fi concept art with bold angular planes (clear Asaro facial/armor planes), clean 2–3 step hard-edge cel shading (zero soft rubbery gradients), hue-shifted cool slate shadows, crisp faction rim light, subtle weathered metal/mineral brush grit. Use even, readable studio lighting so NO structural seams, collars, visors, or jaw joints are lost in pitch-black shadows.
- Background: Completely uniform solid dark slate (#0D131A) for clean binary silhouette masking. NO text, NO labels, NO guide lines, NO UI frame, NO watermark, NO props blocking the face/neck.
```

### 鏡像井召喚師（`mirror`）

```text
Create a clean, production-grade 4-view orthographic character bust turnaround sheet for 3D modeling reference in a dark cinematic hydrogeology RTS game.
- Layout & Camera (CRITICAL for OpenCV calibration): 16:9 horizontal sheet showing EXACTLY 4 aligned chest-up views side-by-side from left to right: [1. Direct Front 0°] [2. Three-Quarter 45°] [3. True Side Profile 90°] [4. Direct Back 180°]. Strict eye-level orthographic projection (ZERO camera tilt, ZERO low-angle distortion). All 4 views MUST align horizontally on the exact same crown, eye-line, chin, and shoulder heights, with generous empty spacing and zero overlap.
- Subject & Modular Parts: Mystic wall-summoner of the Analytical faction (oxidized brass and dark blue-slate stone plates, cyan-gold glow). Smooth-planed closed mask divided exactly down the middle: one half polished brass, the other half dark slate, each half with one narrow horizontal glowing cyan eye slit; a pair of tall mirrored crescent blades rises from both temples like two facing arcs, framing the head without touching each other; small diamond prism floating in a brass setting on the forehead; very wide pointed slate wing collar with fine brass concentric arc inlays. No keel crest, no exposed skin. Elegant, slender neck, wide winged silhouette.
- Art Style & Lighting: Razor-sharp 2.5D stylized dark sci-fi concept art with bold angular planes (clear Asaro facial/armor planes), clean 2–3 step hard-edge cel shading (zero soft rubbery gradients), hue-shifted cool slate shadows, crisp faction rim light, subtle weathered metal/mineral brush grit. Use even, readable studio lighting so NO structural seams, collars, visors, or jaw joints are lost in pitch-black shadows.
- Background: Completely uniform solid dark slate (#0D131A) for clean binary silhouette masking. NO text, NO labels, NO guide lines, NO UI frame, NO watermark, NO props blocking the face/neck.
```

### 水頭延遲機（`tide`）

```text
Create a clean, production-grade 4-view orthographic character bust turnaround sheet for 3D modeling reference in a dark cinematic hydrogeology RTS game.
- Layout & Camera (CRITICAL for OpenCV calibration): 16:9 horizontal sheet showing EXACTLY 4 aligned chest-up views side-by-side from left to right: [1. Direct Front 0°] [2. Three-Quarter 45°] [3. True Side Profile 90°] [4. Direct Back 180°]. Strict eye-level orthographic projection (ZERO camera tilt, ZERO low-angle distortion). All 4 views MUST align horizontally on the exact same crown, eye-line, chin, and shoulder heights, with generous empty spacing and zero overlap.
- Subject & Modular Parts: Hydraulic pressure machine of the Analytical faction (oxidized brass and dark blue-slate stone plates, cyan-gold glow), fully mechanical, no human face. Head is a squat faceted pressure-bell of slate made of three stacked octagonal rings with brass bands cut in a stepped wave pattern; the face is three upright glass gauge tubes side by side, filled with glowing cyan water at three different heights, inside a brass frame; two short horizontal piston cylinders at the sides instead of ears; a flat brass valve wheel on top; broad low gorget with thick brass pipes going down to the chest. No crest, no eyes, no exposed skin. Heavy, wide, drum-like silhouette.
- Art Style & Lighting: Razor-sharp 2.5D stylized dark sci-fi concept art with bold angular planes (clear Asaro facial/armor planes), clean 2–3 step hard-edge cel shading (zero soft rubbery gradients), hue-shifted cool slate shadows, crisp faction rim light, subtle weathered metal/mineral brush grit. Use even, readable studio lighting so NO structural seams, collars, visors, or jaw joints are lost in pitch-black shadows.
- Background: Completely uniform solid dark slate (#0D131A) for clean binary silhouette masking. NO text, NO labels, NO guide lines, NO UI frame, NO watermark, NO props blocking the face/neck.
```

### 艾歐斯（公理堂／選角代表）（`axiom`）

```text
Create a clean, production-grade 4-view orthographic character bust turnaround sheet for 3D modeling reference in a dark cinematic hydrogeology RTS game.
- Layout & Camera (CRITICAL for OpenCV calibration): 16:9 horizontal sheet showing EXACTLY 4 aligned chest-up views side-by-side from left to right: [1. Direct Front 0°] [2. Three-Quarter 45°] [3. True Side Profile 90°] [4. Direct Back 180°]. Strict eye-level orthographic projection (ZERO camera tilt, ZERO low-angle distortion). All 4 views MUST align horizontally on the exact same crown, eye-line, chin, and shoulder heights, with generous empty spacing and zero overlap.
- Subject & Modular Parts: Eos, the old High Speaker and leader of the Analytical faction (oxidized brass and dark blue-slate stone, cyan-gold glow). A stern, gaunt elderly man with exposed face built from hard plaster-cast planes: heavy angular brow, sharp cheekbones, aquiline nose bridge, hollow cheeks; long silver-white beard sculpted as a few large angular pointed locks reaching the chest; left eye covered by a thick brass monocle with a glowing cyan lens, right eye deep in the shadow of the brow. Tall tapering slate-and-brass mitre crown with a large opened brass caliper as its front ornament and a small cyan prism between the caliper points; high dark slate ceremonial collar with stepped brass vernier trim and heavy layered slate shoulder mantle. Severe, regal, tall silhouette.
- Art Style & Lighting: Razor-sharp 2.5D stylized dark sci-fi concept art with bold angular planes (clear Asaro facial/armor planes), clean 2–3 step hard-edge cel shading (zero soft rubbery gradients), hue-shifted cool slate shadows, crisp faction rim light, subtle weathered metal/mineral brush grit. Use even, readable studio lighting so NO structural seams, collars, visors, or jaw joints are lost in pitch-black shadows.
- Background: Completely uniform solid dark slate (#0D131A) for clean binary silhouette masking. NO text, NO labels, NO guide lines, NO UI frame, NO watermark, NO props blocking the face/neck.
```

## 數值解派

### 網格裝甲車（`rover`）

```text
Create a clean, production-grade 4-view orthographic character bust turnaround sheet for 3D modeling reference in a dark cinematic hydrogeology RTS game.
- Layout & Camera (CRITICAL for OpenCV calibration): 16:9 horizontal sheet showing EXACTLY 4 aligned chest-up views side-by-side from left to right: [1. Direct Front 0°] [2. Three-Quarter 45°] [3. True Side Profile 90°] [4. Direct Back 180°]. Strict eye-level orthographic projection (ZERO camera tilt, ZERO low-angle distortion). All 4 views MUST align horizontally on the exact same crown, eye-line, chin, and shoulder heights, with generous empty spacing and zero overlap.
- Subject & Modular Parts: Heavy field engineer of the Numerical faction (scarred dark gunmetal industrial armor, molten amber-orange glow from below). Head is a big flat slab welding mask with chamfered corners, a small wide rectangular amber window set high in it with two vertical protective bars; two square work lamps bolted on top of the helmet like headlights; hinge bolts at the temples; bundles of thick black cables from the jaw to the back; low rounded-corner neck guard, simple riveted shoulder straps with worn hazard stripes. No exposed skin. Blunt, boxy, friendly worker silhouette.
- Art Style & Lighting: Razor-sharp 2.5D stylized dark sci-fi concept art with bold angular planes (clear Asaro facial/armor planes), clean 2–3 step hard-edge cel shading (zero soft rubbery gradients), hue-shifted cool slate shadows, crisp faction rim light, subtle weathered metal/mineral brush grit. Use even, readable studio lighting so NO structural seams, collars, visors, or jaw joints are lost in pitch-black shadows.
- Background: Completely uniform solid dark slate (#0D131A) for clean binary silhouette masking. NO text, NO labels, NO guide lines, NO UI frame, NO watermark, NO props blocking the face/neck.
```

### 迎風差分步兵（`upwind`）

```text
Create a clean, production-grade 4-view orthographic character bust turnaround sheet for 3D modeling reference in a dark cinematic hydrogeology RTS game.
- Layout & Camera (CRITICAL for OpenCV calibration): 16:9 horizontal sheet showing EXACTLY 4 aligned chest-up views side-by-side from left to right: [1. Direct Front 0°] [2. Three-Quarter 45°] [3. True Side Profile 90°] [4. Direct Back 180°]. Strict eye-level orthographic projection (ZERO camera tilt, ZERO low-angle distortion). All 4 views MUST align horizontally on the exact same crown, eye-line, chin, and shoulder heights, with generous empty spacing and zero overlap.
- Subject & Modular Parts: Assault trooper of the Numerical faction (scarred dark gunmetal industrial armor, molten amber-orange glow from below). Closed helmet shaped as a sharp forward wedge like a ship bow, with three stepped swept-back wind fins on each side, each fin longer than the one before; one thin horizontal glowing amber slit visor wrapping around the wedge; angular muzzle guard with three slanted heat vents; beveled steel gorget and medium riveted shoulder pads. No lamps, no exposed skin. Fast, aerodynamic, backward-swept silhouette.
- Art Style & Lighting: Razor-sharp 2.5D stylized dark sci-fi concept art with bold angular planes (clear Asaro facial/armor planes), clean 2–3 step hard-edge cel shading (zero soft rubbery gradients), hue-shifted cool slate shadows, crisp faction rim light, subtle weathered metal/mineral brush grit. Use even, readable studio lighting so NO structural seams, collars, visors, or jaw joints are lost in pitch-black shadows.
- Background: Completely uniform solid dark slate (#0D131A) for clean binary silhouette masking. NO text, NO labels, NO guide lines, NO UI frame, NO watermark, NO props blocking the face/neck.
```

### 加密網格攻城車（`mesh`）

```text
Create a clean, production-grade 4-view orthographic character bust turnaround sheet for 3D modeling reference in a dark cinematic hydrogeology RTS game.
- Layout & Camera (CRITICAL for OpenCV calibration): 16:9 horizontal sheet showing EXACTLY 4 aligned chest-up views side-by-side from left to right: [1. Direct Front 0°] [2. Three-Quarter 45°] [3. True Side Profile 90°] [4. Direct Back 180°]. Strict eye-level orthographic projection (ZERO camera tilt, ZERO low-angle distortion). All 4 views MUST align horizontally on the exact same crown, eye-line, chin, and shoulder heights, with generous empty spacing and zero overlap.
- Subject & Modular Parts: Siege artillery operator of the Numerical faction (scarred dark gunmetal industrial armor, molten amber-orange glow from below). Massive square bunker helmet sunk deep between towering shoulder armor; the whole face plate is a square steel grid that subdivides from large cells at the edge to tiny cells in the center, with molten amber light burning behind it; thick overhanging armored brow; two upright exhaust stacks rise behind the shoulders; huge layered riveted collar covers the chin. No exposed skin. Extremely wide, fortress-like silhouette without visible neck.
- Art Style & Lighting: Razor-sharp 2.5D stylized dark sci-fi concept art with bold angular planes (clear Asaro facial/armor planes), clean 2–3 step hard-edge cel shading (zero soft rubbery gradients), hue-shifted cool slate shadows, crisp faction rim light, subtle weathered metal/mineral brush grit. Use even, readable studio lighting so NO structural seams, collars, visors, or jaw joints are lost in pitch-black shadows.
- Background: Completely uniform solid dark slate (#0D131A) for clean binary silhouette masking. NO text, NO labels, NO guide lines, NO UI frame, NO watermark, NO props blocking the face/neck.
```

### 湧水鑽機（`karst`）

```text
Create a clean, production-grade 4-view orthographic character bust turnaround sheet for 3D modeling reference in a dark cinematic hydrogeology RTS game.
- Layout & Camera (CRITICAL for OpenCV calibration): 16:9 horizontal sheet showing EXACTLY 4 aligned chest-up views side-by-side from left to right: [1. Direct Front 0°] [2. Three-Quarter 45°] [3. True Side Profile 90°] [4. Direct Back 180°]. Strict eye-level orthographic projection (ZERO camera tilt, ZERO low-angle distortion). All 4 views MUST align horizontally on the exact same crown, eye-line, chin, and shoulder heights, with generous empty spacing and zero overlap.
- Subject & Modular Parts: High-pressure drilling machine of the Numerical faction (scarred dark gunmetal industrial armor, molten amber-orange glow from below), mechanical. The helmet crown is a tall blunt cone made of three interlocking toothed drill-bit cutters; the face below has three round thick-rimmed pressure portholes arranged in a triangle, glowing amber; a heavy ring-shaped blowout-preventer collar with large hex bolts all around surrounds the neck; two ribbed high-pressure hoses run from the jaw over the shoulders. No exposed skin. Conical, top-heavy drill silhouette.
- Art Style & Lighting: Razor-sharp 2.5D stylized dark sci-fi concept art with bold angular planes (clear Asaro facial/armor planes), clean 2–3 step hard-edge cel shading (zero soft rubbery gradients), hue-shifted cool slate shadows, crisp faction rim light, subtle weathered metal/mineral brush grit. Use even, readable studio lighting so NO structural seams, collars, visors, or jaw joints are lost in pitch-black shadows.
- Background: Completely uniform solid dark slate (#0D131A) for clean binary silhouette masking. NO text, NO labels, NO guide lines, NO UI frame, NO watermark, NO props blocking the face/neck.
```

### 老周（指揮總站／選角代表）（`command`）

```text
Create a clean, production-grade 4-view orthographic character bust turnaround sheet for 3D modeling reference in a dark cinematic hydrogeology RTS game.
- Layout & Camera (CRITICAL for OpenCV calibration): 16:9 horizontal sheet showing EXACTLY 4 aligned chest-up views side-by-side from left to right: [1. Direct Front 0°] [2. Three-Quarter 45°] [3. True Side Profile 90°] [4. Direct Back 180°]. Strict eye-level orthographic projection (ZERO camera tilt, ZERO low-angle distortion). All 4 views MUST align horizontally on the exact same crown, eye-line, chin, and shoulder heights, with generous empty spacing and zero overlap.
- Subject & Modular Parts: Korr, the veteran rig foreman and leader of the Numerical faction (scarred dark gunmetal industrial armor, molten amber-orange glow from below). A broad, tough man in his fifties with exposed weathered face built from hard plaster-cast planes: massive brow ridge, broken broad nose, wide square jaw, deep cheek planes, one old scar; thick short dark beard cut in blocky angular masses; right eye covered by a square steel targeting optic of four small glowing amber cells, left eye narrow under the heavy brow. Battered steel hard hat with a thick reinforced ridge and a short angular brim, steel ear defenders; enormous beveled riveted neck guard with a glowing molten heat grille at the throat, thick shoulder plates with chipped paint. Heavy, square, bull-necked silhouette.
- Art Style & Lighting: Razor-sharp 2.5D stylized dark sci-fi concept art with bold angular planes (clear Asaro facial/armor planes), clean 2–3 step hard-edge cel shading (zero soft rubbery gradients), hue-shifted cool slate shadows, crisp faction rim light, subtle weathered metal/mineral brush grit. Use even, readable studio lighting so NO structural seams, collars, visors, or jaw joints are lost in pitch-black shadows.
- Background: Completely uniform solid dark slate (#0D131A) for clean binary silhouette masking. NO text, NO labels, NO guide lines, NO UI frame, NO watermark, NO props blocking the face/neck.
```

## AI / SciML 派

### 爬蟲代理（`crawler`）

```text
Create a clean, production-grade 4-view orthographic character bust turnaround sheet for 3D modeling reference in a dark cinematic hydrogeology RTS game.
- Layout & Camera (CRITICAL for OpenCV calibration): 16:9 horizontal sheet showing EXACTLY 4 aligned chest-up views side-by-side from left to right: [1. Direct Front 0°] [2. Three-Quarter 45°] [3. True Side Profile 90°] [4. Direct Back 180°]. Strict eye-level orthographic projection (ZERO camera tilt, ZERO low-angle distortion). All 4 views MUST align horizontally on the exact same crown, eye-line, chin, and shoulder heights, with generous empty spacing and zero overlap.
- Subject & Modular Parts: Data-gathering scout drone of the AI faction (matte carbon-obsidian faceted plates, sharp emerald-cyan optics), fully artificial. Low, flat, forward-stretched insect-like faceted hood; an asymmetric cluster of six small hexagonal emerald lenses of different sizes across the face; two long thin back-swept antenna blades; a small angular intake with four short pincers in place of the mouth; slim segmented neck with modular jaw seams and thin exposed ribbon cables, narrow shoulders. No smooth sphere surfaces, no exposed skin. Lean, low, insect silhouette.
- Art Style & Lighting: Razor-sharp 2.5D stylized dark sci-fi concept art with bold angular planes (clear Asaro facial/armor planes), clean 2–3 step hard-edge cel shading (zero soft rubbery gradients), hue-shifted cool slate shadows, crisp faction rim light, subtle weathered metal/mineral brush grit. Use even, readable studio lighting so NO structural seams, collars, visors, or jaw joints are lost in pitch-black shadows.
- Background: Completely uniform solid dark slate (#0D131A) for clean binary silhouette masking. NO text, NO labels, NO guide lines, NO UI frame, NO watermark, NO props blocking the face/neck.
```

### 黑盒代理機（`blackbox`）

```text
Create a clean, production-grade 4-view orthographic character bust turnaround sheet for 3D modeling reference in a dark cinematic hydrogeology RTS game.
- Layout & Camera (CRITICAL for OpenCV calibration): 16:9 horizontal sheet showing EXACTLY 4 aligned chest-up views side-by-side from left to right: [1. Direct Front 0°] [2. Three-Quarter 45°] [3. True Side Profile 90°] [4. Direct Back 180°]. Strict eye-level orthographic projection (ZERO camera tilt, ZERO low-angle distortion). All 4 views MUST align horizontally on the exact same crown, eye-line, chin, and shoulder heights, with generous empty spacing and zero overlap.
- Subject & Modular Parts: Mass-produced combat android of the AI faction (matte carbon-obsidian faceted plates, sharp emerald-cyan optics), fully artificial. The head is a tall upright monolith-like block with cut corners under a tight streamlined tactical hood; the blank face plate of large flat obsidian facets is broken by one single jagged diagonal emerald fissure from the upper left brow to the lower right jaw, nothing else on the face; clean modular jaw seam; plain square-cut collar and clean angular shoulders. No eyes, no antennas, no smooth sphere surfaces, no exposed skin. Minimal, tall, rectangular silhouette.
- Art Style & Lighting: Razor-sharp 2.5D stylized dark sci-fi concept art with bold angular planes (clear Asaro facial/armor planes), clean 2–3 step hard-edge cel shading (zero soft rubbery gradients), hue-shifted cool slate shadows, crisp faction rim light, subtle weathered metal/mineral brush grit. Use even, readable studio lighting so NO structural seams, collars, visors, or jaw joints are lost in pitch-black shadows.
- Background: Completely uniform solid dark slate (#0D131A) for clean binary silhouette masking. NO text, NO labels, NO guide lines, NO UI frame, NO watermark, NO props blocking the face/neck.
```

### 物理守恆守衛（`pinn`）

```text
Create a clean, production-grade 4-view orthographic character bust turnaround sheet for 3D modeling reference in a dark cinematic hydrogeology RTS game.
- Layout & Camera (CRITICAL for OpenCV calibration): 16:9 horizontal sheet showing EXACTLY 4 aligned chest-up views side-by-side from left to right: [1. Direct Front 0°] [2. Three-Quarter 45°] [3. True Side Profile 90°] [4. Direct Back 180°]. Strict eye-level orthographic projection (ZERO camera tilt, ZERO low-angle distortion). All 4 views MUST align horizontally on the exact same crown, eye-line, chin, and shoulder heights, with generous empty spacing and zero overlap.
- Subject & Modular Parts: Heavy guardian of the AI faction (matte carbon-obsidian faceted plates, sharp emerald-cyan optics), fully artificial. Broad knightly great-helm with thick layered cheek shields and a glowing emerald Y-shaped faceted visor; behind the head stands a broken ring of four separate thick carbon arc segments with glowing emerald inner edges, like a calibration halo; massive high gorget of overlapping plates, thick round-cut pauldrons. No smooth sphere surfaces, no exposed skin. Monumental, protective silhouette dominated by the segmented ring.
- Art Style & Lighting: Razor-sharp 2.5D stylized dark sci-fi concept art with bold angular planes (clear Asaro facial/armor planes), clean 2–3 step hard-edge cel shading (zero soft rubbery gradients), hue-shifted cool slate shadows, crisp faction rim light, subtle weathered metal/mineral brush grit. Use even, readable studio lighting so NO structural seams, collars, visors, or jaw joints are lost in pitch-black shadows.
- Background: Completely uniform solid dark slate (#0D131A) for clean binary silhouette masking. NO text, NO labels, NO guide lines, NO UI frame, NO watermark, NO props blocking the face/neck.
```

### 圖神經節點（`graph`）

```text
Create a clean, production-grade 4-view orthographic character bust turnaround sheet for 3D modeling reference in a dark cinematic hydrogeology RTS game.
- Layout & Camera (CRITICAL for OpenCV calibration): 16:9 horizontal sheet showing EXACTLY 4 aligned chest-up views side-by-side from left to right: [1. Direct Front 0°] [2. Three-Quarter 45°] [3. True Side Profile 90°] [4. Direct Back 180°]. Strict eye-level orthographic projection (ZERO camera tilt, ZERO low-angle distortion). All 4 views MUST align horizontally on the exact same crown, eye-line, chin, and shoulder heights, with generous empty spacing and zero overlap.
- Subject & Modular Parts: Lightning caster of the AI faction (matte carbon-obsidian faceted plates, sharp emerald-cyan optics), fully artificial. Pointed triangular hood; the face plate is a dark faceted surface with five glowing hexagonal nodes joined by thin glowing emerald lines like a small network graph, two nodes at the place of the eyes; three upright forked conductor spikes of different heights rise from the crown, each tipped with a small glowing hexagon; slender neck, collar with thin conductor ribs. No smooth sphere surfaces, no exposed skin. Spiky, trident-crowned, slender silhouette.
- Art Style & Lighting: Razor-sharp 2.5D stylized dark sci-fi concept art with bold angular planes (clear Asaro facial/armor planes), clean 2–3 step hard-edge cel shading (zero soft rubbery gradients), hue-shifted cool slate shadows, crisp faction rim light, subtle weathered metal/mineral brush grit. Use even, readable studio lighting so NO structural seams, collars, visors, or jaw joints are lost in pitch-black shadows.
- Background: Completely uniform solid dark slate (#0D131A) for clean binary silhouette masking. NO text, NO labels, NO guide lines, NO UI frame, NO watermark, NO props blocking the face/neck.
```

### 零度（資料湖樞紐／選角代表）（`datalake`）

```text
Create a clean, production-grade 4-view orthographic character bust turnaround sheet for 3D modeling reference in a dark cinematic hydrogeology RTS game.
- Layout & Camera (CRITICAL for OpenCV calibration): 16:9 horizontal sheet showing EXACTLY 4 aligned chest-up views side-by-side from left to right: [1. Direct Front 0°] [2. Three-Quarter 45°] [3. True Side Profile 90°] [4. Direct Back 180°]. Strict eye-level orthographic projection (ZERO camera tilt, ZERO low-angle distortion). All 4 views MUST align horizontally on the exact same crown, eye-line, chin, and shoulder heights, with generous empty spacing and zero overlap.
- Subject & Modular Parts: Null, the chief architect and leader of the AI faction (matte carbon-obsidian faceted plates, sharp emerald-cyan optics), an elegant cold android. Lower half of the face is visible as pale grey ceramic built from hard plaster-cast planes: sharp cheekbones, straight narrow nose, thin closed mouth, clean modular jaw seams; the eyes are completely covered by a wide wrap-around multi-faceted emerald blade visor that ends in sharp points beyond the temples; tall layered carbon tactical hood with long pointed panels sweeping back like folded paper; tall asymmetric pointed collar with a thin glowing emerald edge line, sharp layered shoulders. No smooth sphere surfaces. Slim, razor-edged, aristocratic silhouette.
- Art Style & Lighting: Razor-sharp 2.5D stylized dark sci-fi concept art with bold angular planes (clear Asaro facial/armor planes), clean 2–3 step hard-edge cel shading (zero soft rubbery gradients), hue-shifted cool slate shadows, crisp faction rim light, subtle weathered metal/mineral brush grit. Use even, readable studio lighting so NO structural seams, collars, visors, or jaw joints are lost in pitch-black shadows.
- Background: Completely uniform solid dark slate (#0D131A) for clean binary silhouette masking. NO text, NO labels, NO guide lines, NO UI frame, NO watermark, NO props blocking the face/neck.
```

## 序率隨機派

### 隨機種子體（`seed`）

```text
Create a clean, production-grade 4-view orthographic character bust turnaround sheet for 3D modeling reference in a dark cinematic hydrogeology RTS game.
- Layout & Camera (CRITICAL for OpenCV calibration): 16:9 horizontal sheet showing EXACTLY 4 aligned chest-up views side-by-side from left to right: [1. Direct Front 0°] [2. Three-Quarter 45°] [3. True Side Profile 90°] [4. Direct Back 180°]. Strict eye-level orthographic projection (ZERO camera tilt, ZERO low-angle distortion). All 4 views MUST align horizontally on the exact same crown, eye-line, chin, and shoulder heights, with generous empty spacing and zero overlap.
- Subject & Modular Parts: Small mutating worker of the Stochastic faction (weathered deep-mine rock armor, deep ultraviolet-amethyst angular crystals). The head is a rough, egg-like hood of layered grey-brown rock cracked open at the front like a geode; inside the crack a dense nest of short violet crystals with one larger glowing crystal as a single eye, placed off center; a small stub of crystal sprouts from the right top; round-backed shoulders of broken stone slabs, thick short stone collar. No human face, no exposed skin. Small, hunched, rounded-but-chipped geode silhouette.
- Art Style & Lighting: Razor-sharp 2.5D stylized dark sci-fi concept art with bold angular planes (clear Asaro facial/armor planes), clean 2–3 step hard-edge cel shading (zero soft rubbery gradients), hue-shifted cool slate shadows, crisp faction rim light, subtle weathered metal/mineral brush grit. Use even, readable studio lighting so NO structural seams, collars, visors, or jaw joints are lost in pitch-black shadows.
- Background: Completely uniform solid dark slate (#0D131A) for clean binary silhouette masking. NO text, NO labels, NO guide lines, NO UI frame, NO watermark, NO props blocking the face/neck.
```

### 蒙地卡羅湧群（`swarm`）

```text
Create a clean, production-grade 4-view orthographic character bust turnaround sheet for 3D modeling reference in a dark cinematic hydrogeology RTS game.
- Layout & Camera (CRITICAL for OpenCV calibration): 16:9 horizontal sheet showing EXACTLY 4 aligned chest-up views side-by-side from left to right: [1. Direct Front 0°] [2. Three-Quarter 45°] [3. True Side Profile 90°] [4. Direct Back 180°]. Strict eye-level orthographic projection (ZERO camera tilt, ZERO low-angle distortion). All 4 views MUST align horizontally on the exact same crown, eye-line, chin, and shoulder heights, with generous empty spacing and zero overlap.
- Subject & Modular Parts: Fast melee raider of the Stochastic faction (weathered deep-mine rock armor, deep ultraviolet-amethyst angular crystals). Narrow head with a long forward-hooked hood ending in a sharp downward beak of slate; under the beak a dark mask with three small glowing violet slit eyes scattered at random angles, two on one side and one on the other; a ragged row of thin crystal quills grows only along the left side of the hood from brow to nape; thin layered splinter collar, narrow asymmetric shoulders. No exposed skin. Lean, predatory, bird-like hooked silhouette.
- Art Style & Lighting: Razor-sharp 2.5D stylized dark sci-fi concept art with bold angular planes (clear Asaro facial/armor planes), clean 2–3 step hard-edge cel shading (zero soft rubbery gradients), hue-shifted cool slate shadows, crisp faction rim light, subtle weathered metal/mineral brush grit. Use even, readable studio lighting so NO structural seams, collars, visors, or jaw joints are lost in pitch-black shadows.
- Background: Completely uniform solid dark slate (#0D131A) for clean binary silhouette masking. NO text, NO labels, NO guide lines, NO UI frame, NO watermark, NO props blocking the face/neck.
```

### 克利金潛伏者（`lurker`）

```text
Create a clean, production-grade 4-view orthographic character bust turnaround sheet for 3D modeling reference in a dark cinematic hydrogeology RTS game.
- Layout & Camera (CRITICAL for OpenCV calibration): 16:9 horizontal sheet showing EXACTLY 4 aligned chest-up views side-by-side from left to right: [1. Direct Front 0°] [2. Three-Quarter 45°] [3. True Side Profile 90°] [4. Direct Back 180°]. Strict eye-level orthographic projection (ZERO camera tilt, ZERO low-angle distortion). All 4 views MUST align horizontally on the exact same crown, eye-line, chin, and shoulder heights, with generous empty spacing and zero overlap.
- Subject & Modular Parts: Heavy burrowing ambusher of the Stochastic faction (weathered deep-mine rock armor, deep ultraviolet-amethyst angular crystals). Very wide, low head with a huge overhanging shovel-shaped stone brow plate that hides the eyes completely; under it a deep horizontal gap with a faint row of small violet sensor points; massive layered stone jaw guard; a sensor array of seven upright amethyst spines of increasing height grows from the left shoulder only; thick strata-layered collar plates like sediment beds. No exposed skin. Broad, low, crushing silhouette, strongly asymmetric because of the spine array.
- Art Style & Lighting: Razor-sharp 2.5D stylized dark sci-fi concept art with bold angular planes (clear Asaro facial/armor planes), clean 2–3 step hard-edge cel shading (zero soft rubbery gradients), hue-shifted cool slate shadows, crisp faction rim light, subtle weathered metal/mineral brush grit. Use even, readable studio lighting so NO structural seams, collars, visors, or jaw joints are lost in pitch-black shadows.
- Background: Completely uniform solid dark slate (#0D131A) for clean binary silhouette masking. NO text, NO labels, NO guide lines, NO UI frame, NO watermark, NO props blocking the face/neck.
```

### 分水體（`braid`）

```text
Create a clean, production-grade 4-view orthographic character bust turnaround sheet for 3D modeling reference in a dark cinematic hydrogeology RTS game.
- Layout & Camera (CRITICAL for OpenCV calibration): 16:9 horizontal sheet showing EXACTLY 4 aligned chest-up views side-by-side from left to right: [1. Direct Front 0°] [2. Three-Quarter 45°] [3. True Side Profile 90°] [4. Direct Back 180°]. Strict eye-level orthographic projection (ZERO camera tilt, ZERO low-angle distortion). All 4 views MUST align horizontally on the exact same crown, eye-line, chin, and shoulder heights, with generous empty spacing and zero overlap.
- Subject & Modular Parts: Water-splitting caster of the Stochastic faction (weathered deep-mine rock armor, deep ultraviolet-amethyst angular crystals). The hood and mask are made of long smooth-cut stone ribbons that split and join again like a braided river, running from the crown down over the face to the chest; violet light flows in the branching channels between the ribbons; no eyes, only the brightest fork of the channels at the brow; four long angular stone ribbons hang off the back of the hood like stiff braids; tall narrow collar of split strata. No human face, no exposed skin. Tall, flowing, vertical, banded silhouette.
- Art Style & Lighting: Razor-sharp 2.5D stylized dark sci-fi concept art with bold angular planes (clear Asaro facial/armor planes), clean 2–3 step hard-edge cel shading (zero soft rubbery gradients), hue-shifted cool slate shadows, crisp faction rim light, subtle weathered metal/mineral brush grit. Use even, readable studio lighting so NO structural seams, collars, visors, or jaw joints are lost in pitch-black shadows.
- Background: Completely uniform solid dark slate (#0D131A) for clean binary silhouette masking. NO text, NO labels, NO guide lines, NO UI frame, NO watermark, NO props blocking the face/neck.
```

### 灰霧（先驗母巢／選角代表）（`prior`）

```text
Create a clean, production-grade 4-view orthographic character bust turnaround sheet for 3D modeling reference in a dark cinematic hydrogeology RTS game.
- Layout & Camera (CRITICAL for OpenCV calibration): 16:9 horizontal sheet showing EXACTLY 4 aligned chest-up views side-by-side from left to right: [1. Direct Front 0°] [2. Three-Quarter 45°] [3. True Side Profile 90°] [4. Direct Back 180°]. Strict eye-level orthographic projection (ZERO camera tilt, ZERO low-angle distortion). All 4 views MUST align horizontally on the exact same crown, eye-line, chin, and shoulder heights, with generous empty spacing and zero overlap.
- Subject & Modular Parts: Grey Mist, the anonymous observer and leader figure of the Stochastic faction (weathered deep-mine rock armor, deep ultraviolet-amethyst angular crystals). A slender human figure completely covered: deep asymmetric hood of heavy layered dark violet-grey cloth and thin slate plates, longer on the left side; in its shadow a wide multi-faceted amethyst tactical goggle visor with a sharp glowing violet edge; lower face covered by an angular slate respirator half-mask with a hard planar nose bridge and chin; a cluster of amethyst crystals grows on the right shoulder with thin sensor needles; overlapping layered collar plates and a folded scarf. No exposed skin. Cold, mysterious, hooded silhouette.
- Art Style & Lighting: Razor-sharp 2.5D stylized dark sci-fi concept art with bold angular planes (clear Asaro facial/armor planes), clean 2–3 step hard-edge cel shading (zero soft rubbery gradients), hue-shifted cool slate shadows, crisp faction rim light, subtle weathered metal/mineral brush grit. Use even, readable studio lighting so NO structural seams, collars, visors, or jaw joints are lost in pitch-black shadows.
- Background: Completely uniform solid dark slate (#0D131A) for clean binary silhouette masking. NO text, NO labels, NO guide lines, NO UI frame, NO watermark, NO props blocking the face/neck.
```
