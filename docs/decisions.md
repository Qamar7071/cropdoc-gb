# Decision log

Append-only. Each entry: date · decision · why · alternatives considered.

## 2026-11-09 · D1 Runtime inference uses ONNX Runtime, not PyTorch
**Why:** the app must install with one command on a weak Windows laptop. ONNX Runtime + NumPy + Pillow
is roughly 50 MB of wheels; PyTorch CPU is far larger. **Condition:** a parity test
(`ml/tests/test_export.py`) must show the ONNX outputs match PyTorch. **Alternative:** a PyTorch
runtime (heavier install, no accuracy gain).

## 2026-11-09 · D2 Every model ends in global-average-pool → linear; the ONNX model outputs CAMs
**Why:** with this head, Grad-CAM equals classic CAM exactly, so heatmaps can be computed without
autograd. The backend stays torch-free and the heatmap is exactly what the model used. A unit test
proves the equality. **Cost:** MobileNetV3's pretrained 960→1280 projection after pooling is
dropped (the head is re-initialized anyway).

## 2026-11-09 · D3 Pretrained weights come from timm's GitHub release assets
**Why:** in this build environment download.pytorch.org and huggingface.co are blocked, but GitHub
release assets are reachable. Weights are pinned by URL; timm filenames carry a SHA256 prefix,
which we verify. On Colab the same timm model names are used.

## 2026-11-09 · D4 Duplicate groups = official leaf map ∪ dihedral pHash ∪ embedding similarity
**Why:** PlantVillage contains several photos of each physical leaf. The repo's `leaf-map.json`
covers ~75% of images, so we use it as ground truth to score our detectors (precision/recall of
"same leaf" pairs), then apply the detectors to the uncovered classes. Groups are formed with
union-find; a group never crosses splits.

## 2026-11-09 · D5 Label space: all 38 PlantVillage classes, plus an optional crop hint
**Why:** comparable to published work, and it covers all 28 PlantDoc classes. A crop hint (the
farmer picks the crop) masks the other crops' classes at inference time.

## 2026-11-09 · D6 PlantDoc is a public field proxy; GB photos are field set #2 (PENDING)
**Why:** the GB photos cannot exist before spring, and the lab-to-field study should not wait.
PlantDoc is clearly labelled as web photos, never presented as GB data.

## 2026-11-09 · D7 Light dependencies for the app and frontend
Plain YAML configs (PyYAML + a small deep-merge), no Hydra. Rate limiting is an in-memory token
bucket (no extra package). i18n is a small React context + JSON files (no i18next). PWA uses a
hand-written service worker (no workbox). **Why:** fewer moving parts for a beginner-maintained
repo and a faster Windows install.

## 2026-11-09 · D8 Pins resolved with `uv pip compile --universal --python-version 3.11`
**Why:** one lock that is valid on Windows, macOS and Linux. On Colab the preinstalled
torch/torchvision are kept and their versions are logged in every run.

## 2026-11-09 · D9 ONNX export always forces eval mode and verifies parity (bug found and fixed)
**What happened:** with torch 2.15's TorchScript exporter, a freshly created wrapper module (training
mode) made the exporter fold BatchNorm with the *dummy input's* batch statistics. The exported model
then ignored most of the image (outputs nearly constant). The parity unit test caught it before any
model shipped; the first embedding pass for duplicate detection was discarded and recomputed.
**Fix:** `cropdoc.export.export_and_verify` sets eval mode, passes `training=EVAL`, and compares ONNX
Runtime with PyTorch on random inputs after every export, deleting the file on mismatch.

## 2026-11-09 · D10 Perceptual hashing alone cannot find same-leaf photos in PlantVillage (measured)
Scored against the official leaf map (pairs of mapped photos within a class), dihedral pHash links at
distance ≤ 4 find 0.16% of true same-leaf pairs at 8% precision (`results/data_audit/dedup_calibration.json`).
Same-leaf photos are re-shoots, not copies, and different leaves on the same plain background look
alike to a 64-bit hash. **Decision:** groups = official leaf map ∪ pretrained-embedding similarity
(threshold calibrated on the leaf map) ∪ pHash near-exact copies (≤ 2 bits, always linked).

## 2026-11-09 · D11 Final duplicate-linking rule (measured against the leaf map)
Generic ImageNet embeddings are also weak at finding same-leaf photos (cosine ≥ 0.96: precision 0.88,
recall 0.9%), because every photo of a class shares the same backdrop. Linking pHash distance ≤ 2
chained 1,240 near-identical Soybean photos into one group (over-merging). **Final rule:** official
leaf map ∪ embedding cosine ≥ 0.9625 (precision 0.92 vs the leaf map) ∪ identical pHash under
rotation/flip. Largest group: 200 photos (3.9% of Soybean healthy), which fits inside one 5% fold.

## 2026-11-09 · D12 App thresholds: energy at the 95%-TPR operating point (Milestone-2 calibration)
The M1 threshold (accept 99% of validation photos) let **19.9% of non-leaf photos** through as "confident"
(`results/ood/ood_summary.json`). Switched to the standard rule fixed in advance: accept 95% of
validation photos (`results/calibration/thresholds.json`). It is chosen on validation only; the OOD sets
were used only to report behaviour, never to tune it. Effect: non-leaf photos answered confidently 2.8%;
lab photos 94.0% (99.2% correct when confident); real-world PlantDoc photos 14.3% (42.5% correct when
confident), so the app now mostly says "not sure / unsupported" on field photos. That is honest given the
21% real-world accuracy. The "not sure" confidence threshold is unchanged (99% selective accuracy on validation).

## 2026-11-09 · D13 Leakage inflation is small for PlantVillage; the lab→field gap is the main problem (measured)
Naive vs group-aware split: +0.24 accuracy points for the frozen-feature head (95% CI −0.12 to +0.64),
+2.0 for 1-NN (a memorizing model), +0.8 to +1.1 for the classical and MLP baselines
(`results/leakage/leakage_summary.json`). The lab→PlantDoc drop is 77 points. The README leads with the
field gap and reports leakage honestly as a smaller, model-dependent effect. Fine-tuned CNNs (Colab block C)
may memorize more: PENDING.

## 2026-11-09 · D14 Windows: detect a broken ONNX Runtime at start-up and guide the fix
A Windows user saw "DLL load failed while importing onnxruntime_pybind11_state", and the app wrongly
suggested retraining the model. The usual cause is a missing or outdated Microsoft Visual C++
Redistributable (x64). Now: (1) the backend separates "engine cannot start" from "model missing" and
shows the fix with the official download link; (2) `scripts/ensure_deps.py` (run by start.bat) test-imports
ONNX Runtime on every start and, only with the user's consent, installs the runtime with winget or opens
the download link; (3) README has a Troubleshooting section. Not reproducible on Linux here; covered by a
unit test that simulates the Windows import error.

## 2026-11-25 · D15 Live Scan runs the model on the server, about two frames per second, with a 2-of-3 vote
**What:** a Live Scan page sends the part of the camera image inside an on-screen box to a new endpoint,
`POST /api/predict/live` (no saving, small transparent heatmap). The page shows a disease as found only when **2 of the
last 3 frames** are `confident` about the same class, and keeps it until the window holds no confident frame for it.
**Why:** single frames can be blurry or caught mid-movement, so answers would flicker; a short vote keeps the screen
steady while reacting within about a second. Server-side inference reuses the exact same ONNX model, temperature
and thresholds as the photo scanner (a test checks that both endpoints agree on the same image), so the safety rules
stay in one place. **Alternatives:** running the model in the browser with onnxruntime-web (works offline on the
phone, but duplicates preprocessing, calibration and OOD logic in TypeScript and adds a ~12 MB download plus a large
WASM runtime; possible later); sending every frame (wasteful on phones and Wi-Fi). Live frames get their own rate
limit bucket (240/min/IP) so they cannot starve photo scans. **Verified:** Playwright with a fake webcam showing a
PlantVillage test photo (desktop landscape and phone portrait frames) locks on the right class with the real model.

## 2026-11-25 · D16 Phone mode = HTTPS on the local network with a self-signed certificate
Browsers expose the camera only on secure origins (`https://` or `localhost`), so a phone opening
`http://192.168.x.x:8000` cannot use Live Scan. `run.py --phone` (`start-phone.bat`, `./start.sh --phone`, `make phone`)
creates a certificate once in `data/app/certs` (EC P-256, valid 825 days, covering the LAN IPs; recreated when the
Wi-Fi address changes), serves on `0.0.0.0:8443`, prints the phone address and exposes it at `GET /api/network` so the
laptop shows a QR code. The phone shows a one-time "not private" warning. Adds the `cryptography` package (wheels for
Windows, macOS, Linux). **Alternatives:** mkcert (needs a CA installed on every phone: too hard for farmers), a tunnel
service (sends photos through a third party), cloud deployment (documented in `docs/deploy.md` for use without a laptop).
When the page is opened over plain HTTP anyway, it explains why and offers "Take a photo" (works everywhere).

## 2026-11-26 · D17 Vercel support: same app as a serverless function, with honest limits
**What happened:** the owner deployed the repository to Vercel and it did not run: Vercel runs serverless functions,
and the repository had no entry point or dependency list it could use (only `backend/requirements.txt` and a start
script). **Changes:** a root `index.py` exposes the FastAPI app; `pyproject.toml` declares the runtime libraries
(pinned like `backend/requirements.txt`, a test keeps them equal; no PyTorch; `[tool.vercel] entrypoint`);
`vercel.json` builds the web app; `.vercelignore` leaves out training code and datasets. On Vercel (`VERCEL` env var)
data goes to `/tmp/cropdoc`, the rate limiter uses the visitor IP from the proxy headers, the model also loads on the
first request if the host skips the start-up event, and `/api/health` reports `temporary_storage: true` so the UI
warns that saved scans are temporary and shared. Because requests are capped at 4.5 MB, the browser now shrinks
photos above 3.5 MB to at most 2048 px JPEG before upload (useful on mobile data everywhere). The Live Scan full
report is shown from the server's answer in a dialog instead of re-reading it from history, so it works when saved
data lives on another copy of the function. **Verified here:** a rehearsal with the upload set from `.vercelignore`,
Python 3.12 (Vercel's default), dependencies installed from `pyproject.toml` (177 MB, limit 500 MB), a read-only
project folder and an unprivileged user: pages, assets, live scan, saving, history and research data all respond.
**Not verified here:** a real Vercel build (vercel.com is not reachable from this environment).
**Alternatives:** frontend on Vercel + API elsewhere (two deployments and CORS for a beginner); recommending only
Render / Hugging Face Spaces (kept as the first choice in `docs/deploy.md` because history persists there).

## 2026-11-26 · D18 Never crash at start-up; detect serverless hosts from several signals
**What happened:** the Vercel deployment answered `500 FUNCTION_INVOCATION_FAILED`. Reproduced here by running the app
through Vercel's own open-source Python handler (`vercel-runtime` 0.26.0, the package Vercel's builder installs) on a
read-only copy as an unprivileged user: when the `VERCEL` variable is not present at runtime, the app tried to create
`data/app` inside the read-only project folder, the start-up step raised `PermissionError`, and the function failed.
**Fix:** (1) serverless detection uses several signals (`VERCEL*`, Vercel's handler variables `__VC_HANDLER_*`,
AWS Lambda variables); (2) `with_writable_storage` test-writes the data folder and falls back to the temp folder
(marked temporary) instead of crashing; (3) a failed start-up no longer stops the server: `/api/health` returns the
reason and other endpoints answer 503 with it; (4) if the app cannot even be imported, `index.py` serves a plain
page with the error type and location (standard library only). **Verified:** with and without `VERCEL`, Vercel's
handler serves `/api/health` (model loaded), `/`, `/live`, a live frame, a saved scan and the history.

## 2026-11-26 · D19 The project requires Python 3.11 (the Vercel build failed on a 3.10 claim)
**What happened:** GitHub shows Vercel's verdict for each commit: the v1.1.1 and v1.1.2 deployments **failed at build
time**, so the older v1.1.0 deployment (no Vercel setup) stayed live and kept answering 500. Vercel installs Python
libraries with `uv lock` on `pyproject.toml`, which resolves *every* Python version the project claims. It claimed
`>=3.10`, but the pinned numpy 2.4 needs 3.11+, so `uv lock` stopped with "No solution found" (reproduced here).
**Fix:** `requires-python = ">=3.11"`; `start.sh`, `start.bat` and `scripts/ensure_deps.py` also ask for 3.11+
(with 3.10 the pinned libraries could never install). A test keeps these in line. `uv lock --no-build` and
`uv sync --no-build --python 3.12` now succeed, as on Vercel.

## 2026-11-26 · D20 vercel.json pins the framework, install and output settings
v1.1.3 still failed to build on Vercel. Reading Vercel's builder code (`@vercel/python`, `@vercel/frameworks`): our
build command runs only when the project's framework is a Python preset; with the dashboard preset "Other" (likely,
because the project was created before the repository looked like a FastAPI app) the build is treated as static and
expects an output folder; and a leftover dashboard Install Command replaces the Python install. `vercel.json` now
sets `"framework": "fastapi"`, `"installCommand": ""` (empty = Vercel installs `pyproject.toml` with uv),
`"outputDirectory": "public"` (the FastAPI preset's static folder; `public/robots.txt` keeps it present).
The real Vercel build log was not available here; the result is read from the commit status on GitHub.

## 2026-11-26 · D21 The real Vercel failure: Root Directory was `backend`
The owner's build log showed `Creating virtual environment at "/vercel/path0/backend/..."`, `Installing required
dependencies from backend/requirements.txt` and `cd: frontend: No such file or directory`: the Vercel project's Root
Directory is `backend`, so Vercel never saw the repository root (model, web app, `pyproject.toml`, `index.py`). That
also explains the earlier 500: Vercel ran `backend/app/main.py` directly and it crashed writing to the read-only
folder (fixed in D18 anyway). **Fix:** set Root Directory to the repository root in the Vercel dashboard (only the
owner can change it). The build command now stops with a plain message naming this setting if `frontend/` is missing.

## 2026-11-26 · D22 Field-robust model v2: pre-registered training, calibration and promotion rules
**Why:** the owner's new brief asks to improve real-world accuracy instead of hiding it; v1 is ~21% correct on
real-world photos. **Data:** PlantDoc gets its own group-aware split (embedding cosine >= 0.95 ∪ identical dihedral
pHash; StratifiedGroupKFold 20: 60/15/25 → 1,545 / 387 / 646 photos, `ml/splits/plantdoc_group_aware.csv.gz`).
**Training (`python -m cropdoc.field_model`):** weighted linear head (lab train + field train), then fine-tune the
last 4 blocks for <= 6 epochs on <= 200 lab photos/class with background randomization (procedural backgrounds only;
the ImageNet photos stay unseen because they are the non-leaf test set) + field train photos x3 with strong
augmentation; best epoch by mean(lab val, field val) macro-F1. **Calibration (validation only):** temperature and the
"not sure" threshold on domain-balanced validation (lab = field weight), lowest confidence with >= 95% accuracy on
kept photos; "unsupported" energy threshold accepts >= 95% of validation photos in each domain.
**Promotion (replaces the lab-only rule 5 for this comparison):** v2 replaces v1 only if field-test macro-F1 improves
by >= 5 points, lab-test macro-F1 drops by <= 1 point, and <= 5% of non-leaf photos are answered "confident".
These rules were written into the code before any test result was seen; a 1-epoch smoke run (152 lab photos)
then checked the pipeline end to end and nothing was changed after it.

## 2026-11-28 · D23 Model v2 is not deployed: it missed the pre-registered lab rule
**Result** (`results/field_model/comparison.json`, one run, 43 minutes on 4 CPU cores, evaluated once):
real-world test photos (646 PlantDoc photos, own group-aware split) accuracy 23.4% → 68.1% (+44.7 points, 95% CI
+40.1 to +49.2), macro-F1 0.227 → 0.678, calibration error 0.479 → 0.074; lab test photos (8,145) accuracy
98.3% → 97.3% (−1.0 points, 95% CI −1.4 to −0.7), macro-F1 0.981 → 0.967; non-leaf photos answered "confident"
2.8% → 3.7%. **D22 rules:** real-world gain ≥ 5 points ✓ (45.1), lab drop ≤ 1 point ✗ (1.37), non-leaf ≤ 5% ✓.
**Decision:** v2 is not promoted; `models/active/` still holds v1 (CLAUDE.md rule 5 is not met either: v2 does not
beat v1 on the group-aware lab test). The rule is kept as written: relaxing it after seeing the test result would make
the pre-registration meaningless. **Open for the owner:** (a) deploy v2 anyway as an explicit, logged owner decision
(`python -m cropdoc.field_model` re-creates and installs it in about 45 minutes once the check is changed), or (b) a new
pre-registered run that also protects lab accuracy (for example more lab photos per class per epoch), judged by the
same rules; it would reuse the same test photos a second time, which must be reported. The comparison is shown on the
Field Intelligence page and in README/MODEL_CARD (generated from `results/field_model/summary.json`).

## 2026-11-28 · D24 Photo check before analysis: too dark, too bright or blurry → "please take another photo"
**What:** brightness = mean grey level (0–255); sharpness = variance of the Laplacian (edge strength) after resizing
to 384 px. **Thresholds (validation only):** each check flags at most 1% of domain-balanced validation photos
(1,504 lab + 387 real-world): min brightness 65.6, max brightness 221.0, min sharpness 70.5
(`models/active/quality.json`, `results/quality/quality_summary.json`). **Measured:** artificially darkened /
brightened / blurred validation photos are flagged 100% / 99.3% / 100% of the time; false alarms on test photos are
2.1% (lab) and 5.3% (real-world). **Behaviour:** status `retake_photo`; the disease is never shown and the scan is not
saved; Live Scan shows the same advice per frame. The threshold code (`ml/src/cropdoc/quality.py`) and the server
check (`backend/app/services/quality.py`) are kept identical by a parity test. **Not covered:** a sharp photo of the
wrong thing (the "unsupported" warning handles that).

## 2026-11-28 · D25 Bilingual Plant Analysis Report; generic treatment categories allowed, products and doses never
The owner's brief asks for English and Urdu on the same screen and for treatment categories and "when to call an
expert". `diseases.json` gains `risk_level` + `risk_reason` (the disease's general loss potential from the cited
sources, not a measurement of the photographed plant), `causes`, `immediate_actions`, `treatment_categories` and
`call_expert_when`; `diseases_ur.json` holds the Urdu (machine-written, `needs_native_review`). The API returns both
languages in `disease_info.report`; the result screen shows them side by side (`lang`/`dir` per text, self-hosted
Noto Nastaliq Urdu font). **Content rule (CLAUDE.md rule 3 updated):** generic categories such as "a fungicide labelled
for this disease" are allowed only in `treatment_categories` and always send the farmer to the extension officer and
the label; product or active-ingredient names (for example "copper-type" was removed), doses, spray intervals and
application methods are never written. Tests check every English and Urdu field.

## 2026-11-28 · D26 Agriculture assistant: knowledge-base retrieval first, Claude optional, never invented answers
**Retrieval:** BM25 keyword search over the disease, crop and tip entries in English, Urdu script and common Roman Urdu
words (small word map); healthy entries count less. **With `ANTHROPIC_API_KEY`:** Claude (default `claude-opus-5-5`,
effort `medium`, server-side fallback) writes a short answer only from the retrieved entries, in the language of the
question, with the same safety rules, and asks a follow-up question when the crop or symptoms are unclear. **Without a
key, on an API error or a refusal:** the best passages are returned in the farmer's language (`mode: knowledge_base`),
kept short for a phone. Roman Urdu questions get Urdu-script answers there (Roman Urdu writers usually read Urdu script
better than English; in AI mode Claude mirrors the exact script). A question that names a disease ("late blight")
ranks that disease above the general crop page.
**Privacy:** the page says questions go to Anthropic in AI mode; CropDoc stores no chats; 20 requests per minute per IP.
Tests use a fake client (no network). **Why not a fully generative bot:** the brief forbids unsupported claims, and a
grounded answer can always show its sources.

## 2026-11-28 · D27 Weather from Open-Meteo through the server; farmer dashboard
**Weather:** Open-Meteo (free, no key, CC BY 4.0 attribution shown) fetched by the server, so the browser contacts no
third party; coordinates rounded to 0.1° (about 10 km); 30-minute cache; `available: false` when offline (everything
else still works); off with `CROPDOC_WEATHER=off`. Advisories are rules of thumb on the forecast (rain likely, frost
≤ 2 °C, heat ≥ 40 °C), not disease predictions. **Dashboard:** the home page is now a farmer dashboard (big Live Scan /
photo buttons, tiles for history, crops, assistant, tips and language, weather and two tips); the research summary
stays below it. **Crops and tips:** 9 crops and 9 tips in English and Urdu with sources (`crops.json`, `tips.json`,
`needs_review: true`).

## 2026-11-28 · D28 The zip keeps `public/` for Vercel; temp-folder tests work on Windows
**What happened:** the downloaded zip had no `public/` folder, because `scripts/package.py` did not list it, but
`vercel.json` sets `"outputDirectory": "public"` (D20). A Vercel project made from that zip could stop with "no output
directory". The GitHub repository already has `public/robots.txt`, so deployments from GitHub were not affected.
**Fix:** `package.py` now includes `public`. The two serverless tests
compared against a hard-coded `/tmp`, while the app uses the system temp folder (`/tmp` on Vercel, `%TEMP%` on
Windows). They now compare against `tempfile.gettempdir()`, so the same check passes on the owner's Windows laptop.
**Verified here (Windows, Python 3.11):** backend tests pass, frontend tests, type check and lint pass, `npm ci && npm
run build` works, and the root `index.py` with `VERCEL=1` reports `model_loaded: true` and serves the web app.
**Not verified here:** a real Vercel build. ML tests need PyTorch, which is not installed in this environment.

## 2026-11-29 · D29 Owner decision: deploy model v2 although it missed the pre-registered lab rule
**Problem reported by the owner:** the live scanner says "No supported leaf in the box" while a leaf is clearly
visible. **Cause (measured):** the camera code is correct (it crops exactly the scan box, 384 px, same preprocessing
as uploads); model v1 learned only from lab photos, and its "unfamiliar photo" energy check rejects 84.8% of
real-world leaf photos (`results/field_model/comparison.json`, v1 field test). **Decision (owner, after seeing the
D23 results and the question "deploy v2 although it breaks rule 5?"):** deploy v2. Nothing was re-tuned: the
evaluated ONNX file, temperature and thresholds were installed as they are (`python -m cropdoc.field_model
--install-saved`; `model_card.json` records the failed check and the owner decision). **What stays true:** v2 missed
the pre-registered rule (lab macro-F1 drop 1.37 > 1 point); README, MODEL_CARD and the Field Intelligence page say
so. **Checked through the app:** every test photo was sent through the app's own upload code (`make verify-model`):
lab test 97.26% (same as reported); real-world test first 68.06% on 645 of 646 photos, because the 646th was a phone
MPO file the upload check rejected; after that fix (D30) 68.11% on all 646, identical to the reported number. **Rule 5** now also requires "not worse on the real-world
test split", and `make promote` refuses sweep runs without a real-world result, so a lab-only model cannot replace
v2 silently. The v1 research results (lab → field gap, OOD, shortcut) stay as a study of the lab-trained model.

## 2026-11-29 · D30 Scanner fixes: leaf check, clearer messages, calmer live loop, phone photo formats
1. **Leaf check:** leaf fraction = share of pixels with a plant colour (hue 40–170°, not grey, not dark; brown is
   excluded because soil is brown). Limit from validation photos only, as for the other checks: at most 1% of
   domain-balanced validation photos flagged → 7.0% (`models/active/quality.json`). Measured: flags 50.3% of
   everyday non-leaf photos (ImageNet sample, evaluation only), 1.2% of lab and 1.5% of real-world test leaves. The
   leaf check runs only when the light is fine (a dark or washed-out photo loses its colours; it gets "too dark"/
   "too bright" instead). Result: `retake_photo` with issue `no_leaf`, message "No leaf in the box".
2. **Three different answers** instead of one: no leaf / poor photo → "take another photo" (with the reason);
   leaf visible but unlike any supported crop → "Unfamiliar leaf: choose the crop" (crop selector hint); low
   confidence → "Not sure: fit one whole leaf inside the box" (the old "move closer" was wrong advice when the leaf
   was too close).
3. **Bug:** the Live Scan photo fallback showed a dark/blurry photo as "unsupported"; it now asks for a retake.
4. **Live loop:** the light meter used only the top-left corner of the box (now the whole box); an unchanged,
   recognised leaf is not re-sent (thumbnail difference, re-checked every 3 s); no requests while the browser is
   offline (message + automatic restart); growing back-off after failures (1.5 → 10 s); continuous auto-focus where
   the camera offers it; "Choose a photo" (gallery) next to "Take a photo".
5. **Uploads:** WebP and MPO (the JPEG variant some phone cameras save) are accepted (found by `make verify-model`:
   a real PlantDoc photo was MPO); upload progress bar (XMLHttpRequest: fetch cannot report upload progress).

## 2026-11-29 · D31 Report: scientific name, honest "risk", conditions, safe treatment, PDF made in the browser
**Added to every disease report:** the cause's scientific name (`pathogen` in `diseases.json`, from the cited
sources), the weather/conditions that favour the disease (`spread`), prevention, generic treatment categories with a
safety line, and when to call an expert (folded under one heading so the screen is not crowded), plus the scan time
(`scanned_at`, server clock). **Severity:** the model does not measure how badly a plant is affected, so the row is
now "Disease risk (general)" with the note that it comes from the sources, not from the photo. The heatmap is labelled
"Where the model looked … not proof of where the disease is". **PDF:** generated in the browser from the report on the
screen (`html-to-image` 1.11.13 + `jspdf` 4.2.1, loaded only when tapped: about 130 KB compressed), so Urdu is drawn by
the browser's own text engine; pages break at blank rows. `jspdf` 3.0.4 was rejected: `npm audit` lists critical
advisories fixed in 4.2.1. Phones that can share files share the PDF itself. **Verified:** e2e downloads the PDF and
checks the file header; a generated PDF was inspected page by page (English and Urdu, attention map, disclaimer).

## 2026-11-29 · D32 My Farm: offline-first on the phone, synced with a secret farm key (no farmer passwords)
**Why this design:** farmers in remote valleys are often offline, may share phones and should not need a password.
Records (profile, fields, activities: planting, irrigation, fertilizer, disease, photo, harvest, note) are saved in
the phone's IndexedDB at once and marked "not yet sent". When online, they are sent to `/api/farm/sync`; the newest
edit wins (deletes are edits). Each phone creates a random farm key; the server keeps only its SHA-256, so the key
itself is never stored. The key doubles as a **recovery code** to see the same farm on another phone. Photos are
made smaller on the phone (≤ 1280 px), uploaded at the next sync, and kept on the phone for offline viewing.
**Honest limits:** on hosts with temporary storage (Vercel) sync is refused (409) and the page says the records stay
on the phone; anyone holding the recovery code can read the farm (the page says to keep it private). Amounts (water,
fertilizer) are the farmer's own notes; the app never suggests quantities. **Verified (e2e):** add profile, field,
records with a photo; offline add → "Offline: saved on this phone" → synced when back online; a second browser with
the recovery code receives the same records and the photo from the server.

## 2026-11-29 · D33 Navigation, dashboard, weather page and assistant upgrades
**Phone bottom bar:** Home, My Farm, a large centre **Scan** button (opens the camera; the live page also takes and
chooses photos), Assistant, More (weather, crops, tips, my scans, photo scanner, library, dashboard, research, about,
district and language). **Home:** welcome (name from My Farm, English/Urdu buttons, profile link), scan buttons,
weather card, feature cards, recent activity (latest scans, latest farm records, weather alerts), tips. **Weather
page:** 7 days (one Open-Meteo request, cached 30 min), district or village search, alerts incl. strong wind gusts,
source and "last updated" time. **Assistant:** voice input (browser speech recognition, Urdu or English; the page says
the browser's speech service is used), read-aloud (only when the phone has a voice for that language), photo questions
(the photo goes through the real scanner first, then its disease is pinned as context), chats saved on the phone
(list, reopen, delete all), and every answer is labelled "Verified CropDoc knowledge" or "AI-written … check with an
expert". **Found and fixed by the new phone-width test:** the assistant page was 28 px wider than a 390 px phone (the
input row could not shrink), which also pushed the fixed bottom bar off screen.

## 2026-11-29 · D34 Shina and Balti: offered, but never machine-translated
The brief asks for Shina and Balti and also says "do not generate fake translations". There are no reliable machine
translators or reviewed resources for these languages here, so: both are selectable (ISO 639-3 codes `scl`, `bft`,
right-to-left), every string falls back to Urdu, then English, and a notice says "translation pending" in Urdu and
English. Qualified translators add strings as drafts; only reviewer-approved strings are served by `/api/i18n/{lang}`
(table `translations`; the admin page comes in Phase 7). The same path can correct the machine-written Urdu.

## 2026-11-29 · D35 Offline: what works without a connection, and what does not
The service worker keeps the app itself (cache first for hashed assets), farming knowledge (crops, tips, disease
library, translations: "stale while revalidate", i.e. shown at once from the phone and refreshed in the background),
and scan reports already opened (network first, phone copy when offline). My Farm works offline through IndexedDB
(D32). Never cached: predictions, the assistant, farm sync and every other request that changes data. **Disease
detection needs the server** (the model runs there), so offline the scanner says so instead of failing vaguely, and a
banner explains what still works. Verified by an e2e test that goes offline through Chromium's real service worker.

## 2026-11-29 · D36 Farming guide and calendar: only sourced content, apricot and GB dates PENDING
**Guide:** one hub for crop pages (Gilgit-Baltistan crops first), disease library, tips, weather and the calendar.
**Apple and cherry** crop pages are generated from the scanner's own disease entries (`diseases.json` /
`diseases_ur.json`, with their sources): no new claims. **Apricot is PENDING:** University of California IPM pages
were the intended sources; the session could not read them (first the network blocked the host; after it was allowed,
the page fetch tool still could not resolve it, and a direct download was refused by the session's safety check), so
no apricot guidance was written. **Calendar:** for each crop, the eight stages of the year (land preparation to
storage) with lines from the crop page and the FAO-based tips (each labelled with its origin), plus the farmer's own
dates from My Farm. Month-by-month dates for Gilgit-Baltistan are PENDING: they change with altitude and need a
verified local source.

## 2026-11-30 · D37 Staff accounts and roles (farmers still need no account)
The brief asks for an admin dashboard "with proper authentication and role-based authorization". Only **staff**
sign in: administrator (everything), editor (market prices, experts, content reviews, approving translations),
agriculture expert (answering farmers' questions), translator (proposing text). Passwords are stored as salted
**scrypt** hashes; the session cookie is random, httpOnly and SameSite=Strict, and only its SHA-256 is stored; every
change needs the `X-Requested-With: CropDoc` header (other sites cannot add it); sign-in is rate-limited (10/min/IP).
The first administrator comes from `CROPDOC_ADMIN_USERNAME`/`CROPDOC_ADMIN_PASSWORD` (environment only, never in the
repository); the e2e suite uses a random password per run. Nobody can approve their own translation, and an
administrator cannot switch off their own account. The admin page is a separate download (farmers never load it).

## 2026-11-30 · D38 Market prices, expert directory and questions: entered by people, never invented
**Market:** there is no reliable public price feed for Gilgit-Baltistan markets, so prices are entered by staff with a
named source (and optional link) and the date they were seen; the page shows the latest price per market, the history,
and says plainly that these are not live data. Empty → "No verified prices yet". **Experts:** listed only when staff
add them with a phone or e-mail and a note on how they were verified; hiding keeps the record. Empty → advice to
contact the district extension office. **Questions:** farmers ask with up to 3 photos, identified only by their
phone's farm key (D32); the optional phone number is shown to staff only; the answer shows the expert's name.
**Monitoring:** lasting numbers come from the database (scans, feedback, questions); scanner outcomes and assistant
answers (including AI failures) are counted since the server started. **Verified:** pytest for every rule above and
an e2e run of the whole loop (empty pages → staff add sourced data → farmer sees it; question → answer; translator
proposes Shina → another person approves → it appears in the app).

## 2026-12-20 · D39 Deployed site had no disease library, crops or tips; home page redesigned
**Bug:** `.vercelignore` listed a bare `data`, which (gitignore rules) also matched `backend/app/data`, so
`diseases.json`, `diseases_ur.json`, `crops.json` and `tips.json` never reached Vercel: the live library, crop pages,
tips and the report's care guidance came back empty (since v1.1.1). Root-only folders are now anchored (`/data`, `/ml`, …)
and `test_vercel_upload_keeps_the_files_the_app_reads` fails if a needed file is dropped again. Disease reference photos
are also read from `frontend/public/library` when no built `frontend/dist` is present (Vite dev server, serverless
bundles), tested in `test_disease_photos_fall_back_to_the_frontend_source_folder`.
**Home:** one job first (scan), then a calm order: hero with greeting, language and the two ways to scan, plus a real
PlantVillage test photo in a scanner frame (no result or confidence drawn on it); three photo cards and one even grid
of shortcuts (phones swipe the photo cards); weather next to the farmer's own activity (one empty state instead of
three empty cards; weather notes are no longer repeated in a separate alerts card); Know the signs and tips are left
out when the server has no data instead of showing empty frames; model numbers move to a dark research band (same
measured values and field warning). The duplicate How it works / Recent scans cards were removed from Home (still on
the scanner page). The language picker is a 4-column segmented control so it never wraps on a phone; bottom-bar labels
no longer wrap. Verified: tsc/eslint, vitest, backend pytest, e2e farmer + farm specs (EN and UR, 390 px no sideways scroll).

## 2026-12-21 · D40 "It does not run on Vercel": 20 seconds of blank page on a slow connection
**Report:** the owner reported that the live site does not run, while the deployment, API and scans all worked. **Cause:** measured
with a real browser on the owner's connection, the page stayed empty for about 20 s on the first visit and 16 s on the
second: nothing was drawn until one 202 kB (gzip) script with every page in it had arrived, and the server told browsers
and Vercel's CDN not to keep any file without asking again.
**Now:** (1) a small bilingual loading screen is inside `index.html` itself, and the stylesheet comes after it, so it
shows with the first small answer; after 8 s it says the connection is slow and offers a retry. (2) Home is first
(about 151 kB gzip); the other pages are separate files, fetched quietly afterwards (`lazyPages.ts`; not when the phone
saves data). (3) Files under `/assets` are kept for a year (their names change with their content), photos for a day,
and Vercel's CDN may answer from its copy (`Vercel-CDN-Cache-Control`; each deployment starts empty). API answers are
never kept. (4) Service worker v6: the saved app page is stored only together with its script and style files; a page
that takes longer than 3 s opens from the phone's copy; "not found" answers are no longer saved (one could leave the app
blank until the cache was cleared). (5) A page that cannot be downloaded shows a retry button, not an empty screen.
**Measured** (same local connection limit for both builds, 300 ms delay, first visit): at 50 kB/s something is visible
after 0.4 s (before 5.5 s) and the scan button after 4.5 s (before 5.7 s); at 20 kB/s 0.5 s (before 12.0 s) and 9.6 s
(before 12.1 s). A slow connection is still slow; it no longer looks broken. Tests: `e2e/slow.spec.ts`, and
`test_web_app_files_can_be_cached_but_pages_stay_fresh`.
