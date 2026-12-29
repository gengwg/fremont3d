# Fremont in 3D

A 3D model of Fremont, California, that runs in the browser. Ride a bike, fly, take BART or follow a tour, in English or Chinese. Built with [Three.js](https://threejs.org), inspired by Roy Tan's [Singapore in 3D](https://sg3d.chazrt.com). Its siblings are [Paris](https://github.com/gengwg/paris3d), [Budapest](https://github.com/gengwg/budapest3d), [Oslo](https://github.com/gengwg/oslo3d), [Geneva](https://github.com/gengwg/geneva3d), [Warsaw](https://github.com/gengwg/warsaw3d), [Baoding](https://github.com/gengwg/baoding3d) and [Wangdu](https://github.com/gengwg/wangdu3d).

## Run it

There is no build step for the site. Serve the `site` folder and open it:

```sh
python3 -m http.server -d site 8000
```

## Rebuild the map

`site/city.json` is made from the files in `data/`:

```sh
node tools/build-city.mjs
```

To refresh `data/` itself, download the two raw files named at the top of `tools/prepare-data.py`, then run that script.

## What is real and what is not

Streets, railways, water, traffic signals and building outlines are at their real positions. About three quarters of the buildings have a measured height; the rest are estimated from their area. Overpasses are lifted wherever the map marks a bridge that crosses something. The valley floor is flat, and the hills start where the houses stop. Walls, roof colors, shop signs, people and traffic are illustrative. Landmarks are simplified by hand, and their cards say what is estimated.

## Data

- OpenStreetMap contributors, [ODbL](https://www.openstreetmap.org/copyright)
- Overture Maps buildings (OpenStreetMap, Microsoft and USGS lidar), [attribution](https://docs.overturemaps.org/attribution/)
- [Terrain Tiles on AWS](https://registry.opendata.aws/terrain-tiles/)
