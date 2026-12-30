# Globe athlete photo import standard

**Default for all new and replacement sports portraits:** use the close head-and-shoulders framing approved for Corban's 2025–26 baseball photo. Retain the uniform, sport-specific context where possible, and use the full-resolution original (not an existing thumbnail).

## Batch workflow

1. Inventory the named original photos in the seasonal Drive sports folders. Match by exact roster identity and active sport; prefer the newest available photo for that sport. Reuse the prior season when the current season's photo is not available. Never guess identities; send ambiguous names, multiple candidates, and group photos to the Profile Review workflow.
2. Review a contact sheet of the batch and record normalized head bounds (including caps/hair) in the auto-oriented image. The batch manifest is a private local file, an array of entries such as `{"source":"originals/example.jpg","head":[0.42,0.10,0.18,0.22]}`, where the four coordinates are left, top, width, height as fractions of the full oriented image.
3. Run `node scripts/crop-portraits.cjs manifest.json /tmp/globe-portrait-output` (Node.js and ImageMagick 7 required). The tool crops each original to the same 10:7 frame, targets a head height of about 46% and 10% headroom, avoids upscaling, writes metadata-stripped 1000×700 WebP files, and flags difficult cases. Already-close images should not be zoomed again. The original is untouched. 
4. Review the output contact sheet as one batch. Adjust the manifest or manually crop only flagged, awkward, or unusual photographs. Do not publish incorrect or nonconsensual photos. Confirm the roster identity and sport as part of the existing approval workflow. Copy only approved crops to `athlete-data/portraits/`, update the corresponding entry in `catalog.js` with its hashed filename and source season, and follow the existing publication and live-check workflow. Retain prior approved photos unless a verified replacement is ready.

This is a **repeatable batch import standard**, not a scheduled Drive monitor or automatic publication service. The head bounds are recorded during the importer’s batch visual review; they do not require the athletic director to crop each individual athlete. Do not use face matching or identity inference; the named source and roster establish identity.

Test geometry with `node scripts/crop-portraits.test.cjs`.
