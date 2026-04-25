# Outsource Interactive Prototype

A clean static web recreation of the 2009 iPhone `Outsource Interactive` prototype.

This project is intentionally build-free so it can run on GitHub Pages from the repository root. It ports the current prototype state: the intro movie and the small hardcoded tile-link puzzle sequence.

The original QuickTime intro is preserved in `assets/outsource_intro_video.mov`, and a browser-friendly MP4 remux is used by default.

## Local Preview

```sh
python3 -m http.server 4173
```

Then open `http://localhost:4173`.

## GitHub Pages

Use GitHub Pages with the source set to the repository root on the publishing branch, or push this folder to a Pages-enabled repository.
