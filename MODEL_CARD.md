# Model card: CropDoc GB plant-disease classifier

## Model details
- **Task:** classify one leaf photo into 38 PlantVillage classes (14 crops; diseases and healthy leaves).
- **Architecture:** MobileNetV3-Large pretrained on ImageNet (timm weights), then global-average-pool and one
  linear layer. Because the head is linear after pooling, the exported model can output class activation maps
  that equal Grad-CAM (unit-tested).
- **Runtime:** ONNX Runtime on CPU (no PyTorch needed). The ONNX/PyTorch parity is checked at export.
- **Version and metrics:** see the table below (generated from `models/active/model_card.json`). The deployed
  model is **v2** (`field-mbv3l-2026-11-26`): fine-tuned on lab photos and real-world photos with background
  randomization. It replaced v1 (lab photos only) by the owner's decision (`docs/decisions.md` D29).
- **Checked through the app:** every lab and real-world test photo was also sent through the app's own upload code
  (`make verify-model`); the results match the training-code numbers (`results/field_model/app_pipeline_check.json`).

## Intended use
- General guidance for farmers, students and extension workers in Gilgit-Baltistan, Pakistan: to recognise a
  likely leaf disease early and to decide when to consult an expert.
- **Not** for diagnosis, regulatory decisions, pesticide choices, or crops outside the 38 classes.

## Training data
PlantVillage colour photos (lab conditions, single leaf, plain background) and PlantDoc real-world web photos
(own group-aware split: 1,545 train / 387 val / 646 test photos, `ml/splits/plantdoc_group_aware.csv.gz`). The
PlantVillage group-aware split:
<!-- BEGIN:data_facts -->
- 54,305 PlantVillage photos in 38 classes (152–5507 per class).
- 41,479 photos belong to groups of the same physical leaf (official leaf map + near-duplicate detection); 20,671 groups in total.
- A naive random split puts a same-leaf sibling of **74.8%** of test photos into training (6,092 of 8,146).
- Group-aware split used for every reported number: 38,010 train / 8,150 val / 8,145 test, 0 groups crossing splits (SHA256 `c45b4f872b70…`).

_Source: `results/data_audit/`, `ml/splits/manifest.json`._
<!-- END:data_facts -->

## Evaluation of the deployed model (lab and real-world test photos)
<!-- BEGIN:quick_metrics -->
| Metric | Value |
|---|---|
| Lab test photos (PlantVillage, group-aware): accuracy / macro-F1 | 97.26% / 0.967 |
| Lab test photos | 8,145 |
| Real-world test photos (PlantDoc, group-aware): accuracy / macro-F1 | 68.11% / 0.678 |
| Real-world test photos | 646 |
| Real-world, crop chosen by the farmer: accuracy | 79.26% |
| Calibration error (ECE) lab / real-world | 0.053 / 0.074 |
| Real-world: answered 'confident' / accuracy when confident | 52.3% / 85.2% |
| Temperature / 'confident' threshold / 'unsupported' energy limit (validation only) | 0.908 / 0.775 / -1.30 |
| Training time (CPU only) | 43.2 min |
| Model | MobileNetV3-Large (ImageNet-pretrained, timm) + global-average-pool + linear head · `field-mbv3l-2026-11-26` |

Deployed by the owner's decision although it missed the pre-registered lab rule (`docs/decisions.md` D29).

_Source: `models/active/model_card.json`, `models/active/calibration.json`, `results/field_model/summary.json`._
<!-- END:quick_metrics -->

## Lab → field (research status)
<!-- BEGIN:research_status -->
| Study | Status | Result file |
|---|---|---|
| Leakage: naive vs group-aware split | ready | `results/leakage/leakage_summary.json` |
| Background uniformity / background-only probe | ready | `results/background/background_summary.json` |
| Lab → real-world photos (PlantDoc) | ready | `results/shift/plantdoc_gap.json` |
| Model v2 trained with real-world photos (v1 vs v2) | ready | `results/field_model/summary.json` |
| Lab → Gilgit-Baltistan field photos | **PENDING** | `results/shift/field_gap.json` |
| Calibration (ECE, reliability) | ready | `results/calibration/calibration_summary.json` |
| OOD detection (AUROC) | ready | `results/ood/ood_summary.json` |
| Few-shot adaptation (PlantDoc) | ready | `results/shift/fewshot_plantdoc.json` |
| Few-shot adaptation (GB photos) | **PENDING** | `results/shift/fewshot_field.json` |
| Grad-CAM mass outside the leaf | ready | `results/explain/cam_outside_leaf.json` |
| Model × augmentation sweep (3 seeds, Colab) | **PENDING** | `results/sweep/summary.json` |
<!-- END:research_status -->

## Model v1 on real-world photos: the lab → field gap (PlantDoc web photos, same classes)
<!-- BEGIN:headline_gap -->
| Same 28 classes | Lab photos (PlantVillage test) | Real-world photos (PlantDoc) | Real-world + crop hint |
|---|---|---|---|
| Accuracy | 98.1% | 20.8% | 50.7% |
| Macro-F1 | 0.982 | 0.198 | 0.510 |
| Calibration error (ECE) | 0.003 | 0.501 | — |
| App says 'confident' | 93.2% | 14.3% | — |
| …and is right when confident | 99.0% | 42.5% | — |
| Photos | 5,774 | 2,578 | 2,578 |

Accuracy drop lab → real-world: **77.2 (95% CI 75.6 to 78.9) points**. PlantDoc photos identical to a PlantVillage photo: 0.

_Source: `results/shift/plantdoc_gap.json` (model v1, trained on lab photos only, the app's model until 2026-11-29; PlantDoc = public web photos, not GB photos)._
<!-- END:headline_gap -->

## Model v1 vs v2 (v2 deployed by the owner's decision)
v2 = the same architecture, fine-tuned on lab photos plus PlantDoc's own group-aware train split, with background
randomization (`python -m cropdoc.field_model`; rules fixed in advance in `docs/decisions.md` D22). It missed the
pre-registered lab rule (lab macro-F1 may drop by at most 1 point) and was deployed by the owner's decision (D29),
because v1 rejected most real-world leaf photos as "unsupported".
<!-- BEGIN:field_model -->
| Measure | v1 (lab photos only) | v2 (lab + real-world photos; **the app's model**) |
|---|---|---|
| Lab test photos: accuracy | 98.3% | 97.3% |
| Lab test photos: macro-F1 | 0.981 | 0.967 |
| Real-world test photos: accuracy | 23.4% | 68.1% |
| Real-world test photos: macro-F1 | 0.227 | 0.678 |
| Real-world: calibration error (ECE) | 0.479 | 0.074 |
| Real-world: share answered 'confident' | 14.7% | 52.3% |
| Real-world: accuracy when 'confident' | 44.2% | 85.2% |
| Non-leaf photos answered 'confident' | 2.8% | 3.7% |

Test photos: 8,145 lab, 646 real-world (PlantDoc web photos, not Gilgit-Baltistan). Real-world accuracy difference v2 − v1: +44.7 points (95% CI +40.1 to +49.2); lab: -1.0 points (95% CI -1.4 to -0.7). Rules: real-world macro-F1 gain 45.12 points (rule: ≥ 5.00 points) ✓; lab macro-F1 drop 1.37 points (rule: ≤ 1.00 points) ✗; non-leaf photos answered 'confident' 3.7% (rule: ≤ 5.0%) ✓. v2 missed a rule fixed before testing; **the owner decided to deploy it anyway** because it fixes the live scanner's "no supported leaf" answers on real photos (`docs/decisions.md` D29).

_Source: `results/field_model/summary.json` (from `comparison.json`)._
<!-- END:field_model -->

## Unfamiliar inputs (model v1 study)
<!-- BEGIN:ood_table -->
| Unfamiliar input | AUROC (max-softmax) | AUROC (energy) | Photos |
|---|---|---|---|
| Unseen diseases (4 held out) | 0.808 | 0.770 | 638 |
| Non-leaf photos (everyday objects) | 0.976 | 0.991 | 985 |
| Real-world leaf photos (PlantDoc) vs lab photos | 0.956 | 0.967 | 2,578 |

With model v1's thresholds (chosen on validation data only): lab photos are answered confidently 94.0% of the time; real-world photos 14.3%; non-leaf photos 2.8%. The rest get "not sure" or "unsupported".

_Source: `results/ood/ood_summary.json`, `results/calibration/thresholds.json`._
<!-- END:ood_table -->

## Shortcut learning (background reliance)
<!-- BEGIN:shortcut -->
- A classifier that sees **only the background** (leaf pixels removed) reaches 59.8% accuracy; one that sees only an 8-pixel border reaches 61.4% (chance: 2.6%, majority class: 3.2%).
- Model v1, leaf painted grey (background only): 24.3% accuracy; background removed (leaf on black): 82.8%; original photos: 98.4%.
- Grad-CAM: 28.5% of the heat falls outside the leaf, while the background covers 40.8% of the image (median ratio 0.67; below 1 = focused on the leaf).

_Source: `results/background/background_summary.json`, `results/explain/cam_outside_leaf.json`._
<!-- END:shortcut -->

## Limitations and known failure modes
- **Domain shift:** field photos (soil, hands, several leaves, shadows, phone cameras) differ from the lab photos.
  v2 learned from real-world web photos too, but it is still right far less often on them than on lab photos
  (v1's accuracy and calibration collapsed on them, tables above). GB field photos: PENDING.
- **Shortcut risk:** PlantVillage backgrounds are uniform per capture session, and the model partly relies on them
  (tables above). Background randomization plus real-world photos (v2, deployed) narrows the gap a lot on
  PlantDoc photos; the full Colab sweep is PENDING.
- **Unsupported inputs:** the photo check flags about half of everyday non-leaf photos as "no leaf"
  (`results/quality/quality_summary.json`); with v2 most of the rest get "not sure" and a few are answered
  "confident" (v1 vs v2 table). Crops outside the 38 classes (e.g. apricot) and unseen diseases of known crops
  are much harder to flag (v1 OOD table).
- **Look-alike diseases** (e.g. early blight vs target spot vs bacterial spot on tomato) are hard even for experts.
- **Label space:** PlantVillage class names do not cover every local disease or variety.

## Ethical considerations
- The model never recommends chemicals or doses. Guidance is limited to cultural practices with cited sources,
  awaiting expert review.
- Every result screen shows: "General guidance only, not a diagnosis. Please consult an agriculture expert."
- Privacy: inference runs locally; uploaded photos are stripped of EXIF/GPS data; there are no accounts.

## Reproducibility
- Split files with SHA256 hashes: `ml/splits/`. Training: v2 `python -m cropdoc.field_model` (`make train-field`,
  seed 42, CPU); v1 `scripts/train_quick.py`. App check: `make verify-model`. Photo check limits: `make quality`.
- Full sweep (3 seeds per configuration): `ml/notebooks/colab_run.ipynb`.
