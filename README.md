# RoboMimic2D project site

Static project page for [RoboMimic2D](https://github.com/sakshi79/robomimic2d), served with GitHub Pages.

The page has no build step. `index.html`, `style.css` and `site.js` render everything from `data/results.json` and the files in `assets/`, both of which are generated from the main repo.

```
index.html         page structure and static copy
style.css          styles (light and dark)
site.js            renders results, dataset stats, observation frames and rollouts
data/results.json  generated: eval curves, dataset stats, rollout metadata
assets/            demo video and poster, 96×96 observation frames, rollout videos
```

## Update the results

From the main `robomimic2d` repo, after evaluating with `scripts/eval_policy.py`:

```bash
python -m scripts.export_site \
    --runs runs/lift2d --dataset data/lift2d.hdf5 \
    --site ../robomimic2d-site --max-epoch 300 \
    --rollouts --seed 100000 --seed 100001 --seed 100002
```

This rewrites `data/results.json`, the observation frames and the rollout videos. Commit and push to publish.

Only `*_seed<N>` runs are exported. The page averages each policy over its training seeds, and the shaded bands span the worst to the best seed. Rollout videos come from the image runs of one training seed (`--rollout-train-seed`, default 1). `--seed` sets the held-out eval seeds for those videos.

The demo video comes from the main repo's GIF:

```bash
ffmpeg -i ../robomimic2d/assets/lift2d_demo.gif -movflags +faststart -pix_fmt yuv420p \
    -vf "scale=trunc(iw/2)*2:trunc(ih/2)*2" -c:v libx264 -crf 26 assets/lift2d_demo.mp4
ffmpeg -i ../robomimic2d/assets/lift2d_demo.gif -frames:v 1 assets/lift2d_poster.png
```

## Preview locally

`site.js` fetches `data/results.json`, which browsers block for `file://` pages, so serve the folder:

```bash
python -m http.server 8000      # then open http://localhost:8000
```

## Publish

Push this folder as a repository, then in **Settings → Pages** set the source to the `main` branch, root folder. The `.nojekyll` file tells Pages to serve the files as they are.
