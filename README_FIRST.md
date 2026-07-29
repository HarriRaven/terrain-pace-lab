# Terrain Pace Lab v0.3.1 — GitHub overlay

These are the final tested application files from the v0.3.1 beta.

## Copy into the cloned repository

Copy all files from this folder into:

`C:\Users\exet4339\terrain-pace-lab`

Choose **Replace the files in the destination** when Windows asks.

This overlay deliberately contains no `terrain_tiles` folder. Copying it over
the repository therefore preserves the existing large static terrain-tile
collection. Do not delete or replace the cloned repository itself.

## Confirm and publish

Open PowerShell and run:

```powershell
cd C:\Users\exet4339\terrain-pace-lab
git status
```

You should see modified application files and several new v3 model files. Then:

```powershell
git add index.html terrain-pace-lab.css terrain-pace-lab.js terrain-pace-model.js tpl-engine-v3.js tpl-independent-model-v3.json OSM_ATTRIBUTION.md MODEL_AND_VALIDATION_NOTES.md README_FIRST.md SHA256SUMS.txt
git commit -m "Release Terrain Pace Lab v0.3.1"
git push origin main
```

The GitHub-linked Netlify project should start a deploy automatically. Check
Netlify's **Deploys** page and then test the live application.

## Release identity

- Application release: v0.3.1
- Model: `tpl_independent_effort_v3_8athlete_uphill_context_20260729`
- Authoritative tested source commit: `575a848`
- Static terrain tiles: preserved from the existing GitHub repository

