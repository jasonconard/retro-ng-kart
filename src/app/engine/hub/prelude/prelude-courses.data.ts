// Généré par tools/hub/kermesse.py (prelude_island.py write_courses) : ne pas
// modifier à la main.
/* eslint-disable */
import type { RegionCourses } from "../challenges/challenge-courses";
import type { PreludePlaces } from "./prelude-catalog";

/** Les parcours des leçons du prélude : portes de drift, tremplin et cibles */
export const PRELUDE_COURSES: RegionCourses = {"drift":{"start":{"x":10560,"y":21480,"rotation":90},"gates":[{"x":10755,"y":21516,"z":16.0,"rotation":69,"half":48.0},{"x":10950,"y":21745,"z":16.0,"rotation":0,"half":48.0},{"x":10755,"y":21974,"z":16.0,"rotation":291,"half":48.0},{"x":10365,"y":21974,"z":16.0,"rotation":249,"half":48.0},{"x":10170,"y":21745,"z":16.0,"rotation":180,"half":48.0},{"x":10365,"y":21516,"z":16.0,"rotation":111,"half":48.0}]},"jump":{"start":{"x":12122,"y":21202,"rotation":0},"ramp":{"a":[12122,21452,16.0],"b":[12122,21516,36.0],"half":24.0},"targets":[{"x":12090,"y":21674,"z":16.0,"r":34,"mult":1},{"x":12154,"y":21716,"z":16.0,"r":34,"mult":1.5},{"x":12118,"y":21762,"z":16.0,"r":32,"mult":2}]}};

/** Les places du prélude : départ, mentor, leçons, arènes, tunnel, belvédère */
export const PRELUDE_PLACES: PreludePlaces = {"box":[9120,19888,12944,22640],"spawn":{"x":9930,"y":21360,"direction":90},"mentor":{"x":10010,"y":21268},"range":{"x":10760,"y":20890,"radius":200},"guardian":{"x":11850,"y":21040,"radius":250},"gate":{"x":11600,"y":20658,"tunnel":0},"exit":{"x":11600,"y":18690,"direction":180},"belvedere":{"x":11600,"y":18594,"z":69.3},"length":1968};
