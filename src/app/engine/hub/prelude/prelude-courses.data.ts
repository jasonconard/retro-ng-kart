// Généré par tools/hub/prelude_island.py (island1_map.py --export) : ne pas
// modifier à la main.
/* eslint-disable */
import type { RegionCourses } from "../challenges/challenge-courses";
import type { PreludePlaces } from "./prelude-catalog";

/** Les parcours des leçons du prélude : portes de drift, tremplin et cibles */
export const PRELUDE_COURSES: RegionCourses = {"drift":{"start":{"x":10570,"y":21180,"rotation":90},"gates":[{"x":10770,"y":21218,"z":16.6,"rotation":68,"half":48.0},{"x":10970,"y":21460,"z":14.9,"rotation":0,"half":48.0},{"x":10770,"y":21702,"z":16.6,"rotation":292,"half":48.0},{"x":10370,"y":21702,"z":15.7,"rotation":248,"half":48.0},{"x":10170,"y":21460,"z":16.0,"rotation":180,"half":48.0},{"x":10370,"y":21218,"z":16.0,"rotation":112,"half":48.0}]},"jump":{"start":{"x":10400,"y":21860,"rotation":90},"ramp":{"a":[10660,21860,16.0],"b":[10724,21860,36.0],"half":24.0},"targets":[{"x":10842,"y":21822,"z":16.0,"r":34,"mult":1},{"x":10902,"y":21898,"z":16.0,"r":34,"mult":1.5},{"x":10964,"y":21852,"z":16.2,"r":32,"mult":2}]}};

/** Les places du prélude : départ, mentor, leçons, arènes, tunnel, belvédère */
export const PRELUDE_PLACES: PreludePlaces = {"box":[9120,19888,12944,22640],"spawn":{"x":9930,"y":21360,"direction":90},"mentor":{"x":10010,"y":21268},"range":{"x":10760,"y":20890,"radius":200},"guardian":{"x":11600,"y":21000,"radius":250},"gate":{"x":11600,"y":20658,"tunnel":0},"exit":{"x":11600,"y":18690,"direction":180},"belvedere":{"x":11600,"y":18594,"z":69.3},"length":1968};
