import {
  BossLock,
  LOCK_BACK,
  LOCK_UP,
  lockRise,
  lockTilt,
} from "./boss/boss-lock";
import { SITE_RANGE } from "./challenges/challenge-starts";
import { PilotTags, PilotTagsHost } from "../../shared/pilot-tags/pilot-tags";
import { version } from "../../../../package.json";
import {
  FinishedFrames,
  showsUnfinishedFrames,
} from "../render/finished-frames";
import { capPixelRatio } from "../render/pixel-ratio";
import { leaveReturn, noteLost, takeLostReturn } from "../render/lost-renderer";
import { rendererUsed } from "../render/renderer-choice";
import { firstValueFrom } from "rxjs";
import {
  disposeHubDecals,
  HUB_DECALS,
  hubDecalLush,
  setHubDecals,
} from "./hub-decals";
import { decalSurface, HubAntiGravity } from "./hub-antigravity";
import { applySpaceSky, HubStation } from "./hub-station";
import { isRibbon, prepareRibbon } from "../world/antigravity";
import { WindInfo, weatherIcon, windInfo, windOnScreen } from "./hub-hud";
import { HubWater, showWaterStyle } from "./hub-water";
import { setHubHeadlights } from "./hub-headlights";
import {
  CRATER_FOG,
  CRATER_HUD,
  CRATER_SITE,
  CRATER_WEATHER,
  HubCrater,
  applyCraterSky,
  craterAt,
  craterTint,
} from "./hub-crater";
import { HubLamps } from "./hub-lamps";
import { HubMist, MIST } from "./hub-mist";
import { MineBats } from "./hub-mine-bats";
import { HubCrops } from "./hub-crops";
import { HubGrass } from "./hub-grass";
import { TrampleTrail } from "./hub-trample";
import { advanceHubTime, HUB_TIME, HUB_WIND, HubWind } from "./hub-wind";
import {
  addHubDebug,
  FROZEN_WIND,
  freezeHubUniforms,
  HubDebugHost,
  HubDebugView,
  hubDebugRotation,
  hubDebugView,
  hubDebugViewFromUrl,
  installHubDebug,
} from "./hub-debug-views";
import { Injectable, computed, inject, signal } from "@angular/core";
import {
  Camera,
  Color,
  ColorManagement,
  Fog,
  LinearSRGBColorSpace,
  type Material,
  MathUtils,
  Object3D,
  PerspectiveCamera,
  Scene,
  Vector3,
} from "three";
import {
  DRIFT_PICS,
  DriftFire,
  FALL_DROP_TIME,
  MoveAction,
  Racer,
  RacerStatus,
  RotateDirection,
  TRICK_BOOST,
  TRICK_MIN_AIR_TICKS,
  TRICK_WINDOW,
  opponentDriftPic,
  viewPic,
} from "../models/racer";
import type { Point } from "../models/point";
import { flipPose, flipping, spinTurn } from "../models/flip";
import { POWERS, PowerAim, PowerId, drawCrazy } from "../models/power";
import { NO_PERMITS, PermitLevels, boostFor } from "./school/weapon-school";
import {
  ArenaGame,
  Difficulty,
  ROAM_CLASS,
  GameMode,
  RACE_RULES,
  Rules,
} from "../models/rules";
import { Driver } from "../models/driver";
import { SoundKey } from "../models/sound";
import { CAMERA_FOCUS, CAMERA_HEIGHT } from "../kart.constants";
import { DROWN_SHARE, RacerService } from "../services/racer.service";
import { ControlsKey } from "../enums/controls";
import { ControlsService } from "../services/controls.service";
import { ControlsType } from "../enums/controls";
import { AudioService } from "../services/audio.service";
import { normalizeAngle } from "../ai/ai-driver";
import {
  RETRO_LINES,
  fpsCap,
  frameInterval,
  SettingsService,
} from "../../shared/services/settings.service";
import { I18nService } from "../../shared/i18n/i18n.service";
import {
  ATTR_BRIDGE,
  ATTR_ROAD,
  ATTR_LAVA,
  Island,
  IslandInfo,
  IslandSite,
  islandProp,
  nearestFree,
  nearestShore,
} from "./island";
import { Chunks } from "./chunks";
import {
  disposeSignpostSites,
  HubProps,
  lavaLadlePieces,
  setSignpostSites,
} from "./hub-props";
import { FarTerrain } from "./hub-far";
import { HorizonData, HubHorizon, loadHorizon } from "./hub-horizon";
import { HubLandmarks, Landmark, loadLandmarks } from "./hub-landmarks";
import { HubAirship } from "./hub-airship";
import { HubRareFox } from "./hub-rare-fox";
import { RareAnimal } from "./rare/rare-animal";
import { createRareAnimals } from "./rare/rare-animals";
import { rareSound, rareSoundFiles } from "./rare/rare-sounds";
import {
  GameShot,
  GameSoundId,
  gameSound,
  readySounds,
} from "./sounds/game-sounds";
import { Ground, RoadLooks, groundUnder } from "./sounds/ground-sounds";
import { KartSounds } from "./sounds/kart-sounds";
import { PlaceSounds, indoors } from "./sounds/place-sounds";
import { barRate, noteRate } from "./sounds/site-sounds";
import { inHours } from "./rare/rare-table";
import { CloudWeather } from "./hub-clouds";
import { HubSky } from "./hub-sky";
import { DAY_LENGTH, HubClockService } from "./hub-clock.service";
import {
  HUB_LIGHT,
  disposeHubGlow,
  setHubGlow,
  setHubPlotGlow,
  setHubGround,
  setHubLight,
} from "./hub-light";
import { createSkyState, daylightAt, formatHour, skyAt } from "./time-of-day";
import { HubWeatherState, WEATHER_SLOT, rainOf } from "./weather/hub-weather";
import {
  FORECASTER,
  FORECAST_ONLINE,
  Forecast,
  ForecastKeeper,
} from "./weather/hub-forecast";
import { HubMarkers, PAD_TRIGGER } from "./hub-markers";
import {
  AdaptiveResolution,
  FoundResolution,
  HUB_PROFILES,
  HubProfile,
  hubProfile,
  withDistances,
  qualityLevel,
  LOW_MEMORY_DECALS,
  lowMemoryKnown,
  rememberLowMemory,
} from "./hub-profile";
import { disposeHubMaterials, setHubMaterials } from "./hub-materials";
import { HUB_WEATHERS } from "./weather/hub-weather-catalog";
import { HubParticles } from "./weather/hub-particles";
import { HubLampionHalos } from "./hub-lampion-halos";
import {
  dryLine,
  WADE_VIEW_SINK,
  WadeLine,
  WadeWake,
  wadeSprite,
} from "./hub-wade";
import { HubStreets } from "./hub-streets";
import { HubTraffic } from "./traffic/hub-traffic";
import type { Obstacle, TrafficKart } from "./traffic/traffic-sim";
import { Interiors } from "./interiors/interior-plan";
import type { InteriorPlan } from "./interiors/interior-plan";
import { TunnelTerrain, mouthPull, tunnelFloorAt } from "./hub-tunnels";
import { Notice, NoticeService } from "./notices/notice.service";
import { noticeSound } from "./notices/notice-sounds";
import {
  AnimalCalls,
  TreantSteps,
  heardAt,
  treantStepSounds,
  propsAround,
  waterfallNear,
} from "./animal-sounds";
import {
  DockId,
  HOME,
  PIER_REACH,
  dockAt,
  ferryDecks,
  landing,
} from "./archipel/ferry";
import {
  BUILD_HOUR,
  BUILD_WEATHER,
  HubArchipel,
} from "./archipel/hub-archipel";
import { type Decor, decorProps, standing } from "./archipel/decor";
import { type LandPlan, landFor, sameLand } from "./archipel/land";
import type { Piece, Pose } from "./archipel/pieces";
import {
  PLOTS,
  changedBox,
  isPlot,
  plotBase,
  plotBox,
  plotCorner,
  plotNear,
  plotRegion,
  plotSea,
  plotShore,
} from "./archipel/plot";
import { PlotsFar, farPlot } from "./archipel/plot-far";
import { plotGlows } from "./archipel/plot-light";
import { PLOT_SIZE } from "./archipel/plot-shape";
import { PlotWork } from "./archipel/plot-work";
import { MAX_PIECES } from "./archipel/track";
import { treantStride } from "./hub-wildlife";
import {
  AmbienceMix,
  THUNDER_URLS,
  Skylarks,
  ambienceTargets,
  thunderFor,
} from "./ambience";
import { IslandMusic } from "../music/island-music";
import {
  BOSS_LAST_MUSIC,
  BOSS_MUSIC,
  END_MUSIC,
  NEON_LOOP,
  NEON_TRACK_MUSIC,
  PODIUM_MUSIC,
  RACE_VOLUME,
  raceEnd,
  soundOfFile,
} from "../music/library/music-catalog";
import {
  LAST_LAP_DUCK,
  LAST_LAP_SIGNAL,
  lastLapTempo,
} from "../music/last-lap";
import {
  IncomingCue,
  THREAT_DUCK,
  Threat,
  sameThreats,
  shownThreats,
} from "../world/threats";
import { raceSound } from "../music/race-music";
import { MusicPlayerService } from "../music/library/music-player.service";
import { musicStateOf } from "../music/music-state";
import { isCaveBat } from "./hub-wildlife";
import {
  FOG_CLEAR,
  WeatherEvents,
  applyWeather,
  fogRange,
} from "./weather/hub-weather-fx";
import { HubReturn } from "./hub-state.service";
import { HubBoostPads, PAD_BOOST } from "./hub-boost";
import { HubRings, RING_BOOST, ringBonus } from "./hub-rings";
import { BowlLevel, CraterCull } from "./hub-crater-cull";
import { HallCull } from "./hub-hall-cull";
import { LavaPhase, LavaRise, LavaRiseView, LavaState } from "./hub-lava-rise";
import { HubLanes } from "./hub-lanes";
import { SpeedFx, SpeedLines } from "../world/speed-fx";
import {
  MotionBlur,
  motionBlurAmount,
  prefersReducedMotion,
} from "../render/motion-blur";
import { HeatFollower, heatHazeAmount, lavaHeat } from "../render/heat-haze";
import { outlinesDrawn, outlinesSetting } from "../render/outline";
import { HubDecks } from "./hub-decks";
import { HubMothership } from "./hub-mothership";
import { applyHubPalettes, updateHubStyle } from "./hub-style";
import { HubShadows, shadowLevel } from "./hub-shadows";
import { HUB_SHADOW_MAP } from "./hub-shadow-map";
import { setHubGroundCalm } from "./hub-ground";
import { HubPlatforms } from "./hub-platforms";
import {
  HubCircuitFeatures,
  HubFeatures,
  HubFeaturesHost,
  loadFeatures,
} from "./hub-features";
import { HIT_SPIN, spinKart } from "../traps/trap";
import { playTrapSound } from "../traps/trap-sounds";
import { playAntiGravitySound } from "../world/antigravity-sound";
import { HONK_GAP, playHonkSound } from "../race/honk-sound";
import { HubWindWisps, wispCount } from "./weather/hub-wind-wisps";
import {
  HubRainImpacts,
  SPOT_GROUND,
  SPOT_NONE,
  SPOT_WATER,
  rainImpactIntensity,
  rainImpactsOn,
} from "./weather/hub-rain-impacts";
import {
  ITEM_ALERTS,
  ITEM_SOUNDS,
  ItemSoundKind,
  MissileAlarm,
  itemHeard,
  itemLoopsHeard,
  itemVolume,
} from "../world/item-sounds";
import { playWaterNoise, waterNoiseVolume } from "./water-noise";
import { Actions } from "../ai/ai-driver";
import { CarnetService, CarnetToast } from "./carnet/carnet.service";
import {
  HintSteleService,
  decodeHintSteles,
  steleFront,
} from "./carnet/hint-steles";
import { FOCUS_REACH, FOCUS_TIME, HubFocus } from "./hub-focus";
import { HubMirror, mirrorAngle } from "./hub-mirror";
import {
  HUB_RENDERER_KEY,
  HubNodePlan,
  HubRenderer,
  hubNodePlan,
  hubRendererFlag,
  setHubNodes,
} from "./hub-node-materials";
import {
  adaptPointsForWebGPU,
  createRenderer,
  ThreeWebGPUModule,
  deviceBack,
} from "../render/renderer-factory";
import {
  CompileOptions,
  WARM_LAYER,
  compileEverywhere,
  hurryFrames,
  keepCompiled,
} from "./hub-compile";
import {
  HubCompileWatch,
  PerfLine,
  compileReport,
  perfLog,
} from "./hub-compile-watch";
import { HUB_PERF_KEY, HubPerf, HubPerfResult } from "./hub-perf";
import {
  PerfSweepHost,
  SweepConfig,
  SweepOptions,
  pipelineSummary,
  runPerfSweep,
} from "./hub-perf-sweep";
import { placeFocus } from "./hub-place-view";
import {
  HubTalk,
  HubTalkShown,
  TALK_OVER,
  TalkPoint,
  talkInSight,
  talkScreen,
} from "./hub-talk";
import {
  FaunaFocus,
  FaunaSeedReader,
  faunaSeedGuess,
  FaunaTracker,
  faunaBearing,
} from "./hub-fauna-track";
import { FaunaSighting, faunaAround } from "./carnet/carnet-detect";
import { islandAreaNames } from "./carnet/area-names";
import { HubDoors } from "./hub-doors";
import { DriverService } from "../services/driver.service";
import { RaceResult } from "../models/raceResult";
import { CARRY_RELEASE, CarryPath, Magnets, carryPose } from "../world/magnets";
import {
  createAi,
  gridRacer,
  opponentLooks,
  pickOpponents,
} from "../race/starting-grid";
import { aiVehicle } from "../race/ai-vehicles";
import {
  FIGURE_BOOST,
  FIGURE_FROM,
  FIGURE_MISSED,
  FIGURE_REST,
  StickRing,
  figureTime,
  figureTurn,
  landFigure,
  roomForFigure,
  startFigure,
  stepFigure,
} from "../race/figure";
import { openPilots } from "../race/pilot-locks";
import {
  HubRaceCourse,
  HubRaceVolcano,
  lineLevel,
  loadRaces,
} from "./race/hub-race-data";
import { HubArena, loadArenas } from "./race/hub-arena-data";
import {
  BossArena,
  FightInfo,
  bossInfo,
  decodeBossArenas,
  drawBossPower,
  playerBossHp,
} from "./boss/boss-catalog";
import {
  DIVE_FROM,
  HubBossFight,
  HubBossHost,
  bossCourse,
} from "./boss/hub-boss";
import { BossEvents } from "./boss/boss-foe";
import { SandSerpent, SerpentEvents } from "./boss/sand-serpent";
import { SerpentView } from "./boss/serpent-view";
import { Wukong, WukongEvents } from "./boss/wukong";
import { WukongView } from "./boss/wukong-view";
import { AzureDragon, DragonEvents } from "./boss/azure-dragon";
import { AzureDragonView } from "./boss/azure-dragon-view";
import { dragonShots } from "./boss/dragon-sounds";
import { Bourbeux, BourbeuxEvents } from "./boss/bourbeux";
import { BourbeuxView } from "./boss/bourbeux-view";
import { Kraken, KrakenEvents } from "./boss/kraken";
import {
  krakenSoundFiles,
  krakenSoundsOf,
  krakenTake,
  playKrakenSound,
} from "./boss/kraken-sounds";
import { KrakenStage } from "./boss/kraken-stage";
import { KrakenView } from "./boss/kraken-view";
import {
  KRAKEN_ARENA,
  KRAKEN_ID,
  islandBossArenas,
  krakenPier,
} from "./boss/kraken-cove";
import { divePitch, diveRoll } from "./progression/dive";
import { Aigle, AigleEvents } from "./boss/aigle";
import { Carpe, CarpeEvents } from "./boss/carpe";
import { CARPE_ID } from "./boss/carpe-falls";
import { CarpeStage } from "./boss/carpe-stage";
import { CarpeView, WAITING as CARPE_WAITING } from "./boss/carpe-view";
import { AigleView } from "./boss/aigle-view";
import { KingEvents, RoiChampignon } from "./boss/roi-champignon";
import { Colosse, COLOSSE_ID, ColosseEvents } from "./boss/colosse";
import { colosseShots, colosseState, stormLoop } from "./boss/colosse-sounds";
import { ColosseView } from "./boss/colosse-view";
import { RoiChampignonView } from "./boss/roi-champignon-view";
import { kingShots } from "./boss/roi-sounds";
import { MUSHROOM_KING_ID } from "./boss/mushroom-glade";
import { TITAN_ID } from "./boss/titan-crater";
import { TitanEvents, TitanLave } from "./boss/titan-lave";
import { ASLEEP, TitanLaveView } from "./boss/titan-lave-view";
import { titanShots } from "./boss/titan-sounds";
import { Capitaine, CapitaineEvents } from "./boss/capitaine";
import {
  Moissonneuse,
  MOISSONNEUSE_ID,
  MoissonneuseEvents,
} from "./boss/moissonneuse";
import {
  harvestLoop,
  harvestShots,
  harvestState,
} from "./boss/moissonneuse-sounds";
import { MoissonneuseView } from "./boss/moissonneuse-view";
import { capitaineShots } from "./boss/capitaine-sounds";
import { CapitaineView } from "./boss/capitaine-view";
import { CAPITAINE_ARENA, CAPITAINE_ID, shipBlocks } from "./boss/ghost-ship";
import {
  GhostShipModels,
  GhostShipView,
  loadGhostShip,
} from "./boss/ghost-ship-view";
import { DjNeon, NeonEvents } from "./boss/dj-neon";
import { neonShots } from "./boss/dj-neon-sounds";
import { DjNeonView } from "./boss/dj-neon-view";
import { NEON_TUNE } from "./boss/neon-music";
import { NeonTrack } from "./boss/neon-track";
import type { NeonTuneId } from "./boss/neon-score";
import { NEON_ID, stageCrag, WAITING } from "./boss/neon-stage";
import { aerieCrags, aerieOf } from "./boss/aerie";
import { AerieView } from "./boss/aerie-view";
import type { SwampFlood } from "./boss/swamp-flood";
import { EYE_WAIT, IsletGround, IsletSecret, secretAt } from "./islets/islets";
import { cupHostAt } from "./cup/cup-hosts";
import { cupStandBlocks } from "./cup/cup-stand";
import { CustomCupService } from "./cup/custom-cup.service";
import { FISHERMAN, isletNpcs } from "./islets/islet-folk";
import {
  WAVE_RACE,
  WaveBuoys,
  inWreck,
  seaState,
  waveCourse,
  waveSite,
} from "./waves/wave-course";
import { WaveRaceView, playBuoySound } from "./waves/wave-race-view";
import { IsletsView } from "./islets/islets-view";
import { IsletService } from "./islets/islet.service";
import { playIsletSound } from "./islets/islet-sounds";
import { playSlimeSound, SlimeSoundKind } from "./boss/bourbeux-sounds";
import { playJumpCue } from "./boss/jump-cue";
import { SerpentSoundKind, playSerpentSound } from "./boss/serpent-sounds";
import { BossMarkers } from "./boss/boss-markers";
import { loadWaiting } from "./boss/boss-waiting";
import { Guardian, GuardianEvents } from "./prelude/guardian";
import { GuardianView } from "./prelude/guardian-view";
import {
  RAFFLE_NEIGHBOURS,
  type StandEvents,
  TomatoCannon,
  isStand,
  neighbourGrid,
} from "./prelude/fair-stands";
import { StandsView } from "./prelude/stands-view";
import { type StartResult, applyStart } from "../race/start-gauge";
import { DRAFT_BOOST, DRAFT_BOOST_TIME } from "../race/slipstream";
import { fairCourse, fairRoad } from "./prelude/fair-race";
import { insidePrelude } from "./prelude/prelude-catalog";
import {
  HubChallengeCourses,
  challengeRamps,
} from "./challenges/hub-challenge-courses";
import { themeNpcs } from "./challenges/hub-theme-courses";
import { INTRO_TIME, introShot } from "./cup/cup-intro";
import type { QuestMarks } from "./quests/hub-quests";
import { schoolNpcs } from "./school/hub-school";
import { villageNpcs } from "./village/hub-village";
import { AbilityService } from "./progression/ability.service";
import {
  FLOAT_INFLATE,
  floatsOn,
  seaCurrent,
  waveTilt,
} from "./progression/amphibious";
import { AbilityId, COURSE_NEEDS } from "./progression/abilities";
import { challengePowers } from "./progression/allowed";
import { roofUnder } from "./progression/flight-roofs";
import { KartSky, SkyHud } from "./progression/kart-sky";
import {
  BOUNCY_CAPS,
  CAP_REACH,
  capLaunch,
  capTop,
} from "./progression/cap-bounce";
import { DeepNews, HubDeep } from "./deep/hub-deep";
import { DeepService } from "./deep/deep.service";
import { type DiveHud, diveGauge } from "./deep/dive-gauge";
import { DEEP_ENGINE, deepLoops, deepNewsSound } from "./deep/deep-sounds";
import {
  CITY_RACE,
  CITY_SHORE,
  atCityStart,
  cityCourse,
  citySite,
} from "./deep/city/city-course";
import {
  CityKarts,
  CityRace,
  cityHost,
  cityLevel,
} from "./deep/city/city-race";
import {
  DEEP_ORIGIN,
  type DeepGate,
  deepSeenFromIsland,
  deepZoneName,
} from "./deep/deep-layout";
import {
  GLIDE_OPEN_TICKS,
  Glider,
  glideRoll,
  glideTop,
} from "./progression/glider";
import { HubAloft } from "./aloft/hub-aloft";
import { AloftService } from "./aloft/aloft.service";
import { HubOldTree } from "./oldtree/hub-oldtree";
import { OLD_TREE, TREE_GRASSLESS } from "./oldtree/old-tree";
import { type WildSpot, wildPlaces } from "./oldtree/wild-places";
import { HubSanctuary, type SanctuarySound } from "./sanctuary/hub-sanctuary";
import { SANCTUARY_DRAFT, SANCTUARY_GRASSLESS } from "./sanctuary/sanctuary";
import { SanctuaryService } from "./sanctuary/sanctuary.service";
import { HubTiny } from "./tiny/hub-tiny";
import {
  onPetal,
  TINY_RACE,
  tinyCourse,
  tinyGround,
  tinyRoad,
  tinySite,
} from "./tiny/tiny-course";
import { tinyGrassless } from "./tiny/tiny-ground";
import { TinyService } from "./tiny/tiny.service";
import { aloftWall } from "./aloft/aloft-places";
import { HubSkyGarden } from "./sky-garden/hub-sky-garden";
import { SkyGardenService } from "./sky-garden/sky-garden.service";
import { skyGardenWall } from "./sky-garden/sky-places";
import { KartClimb } from "./progression/kart-climb";
import { NookView } from "./progression/nook-view";
import { NookService } from "./progression/nook.service";
import {
  fromNook,
  Nook,
  nookClearings,
  nookFloor,
  nookOf,
  NOOKS,
  Nooks,
} from "./progression/nooks";
import {
  KartShrink,
  type ShrinkHud,
  GRASS_TOP,
  ROAD_TOP,
  seesFrom,
  shrunkHeight,
  TINY_TOP,
} from "./progression/kart-shrink";
import { LENT_SCALE } from "./progression/shrink";
import { KartObsidian } from "./progression/kart-obsidian";
import { type ObsidianHud, obsidianOff } from "./progression/obsidian";
import {
  LAVA_PASSAGES,
  LAVA_TREASURE,
  lavaBound,
  lavaTreasureAt,
} from "./progression/obsidian-places";
import { ObsidianView } from "./progression/obsidian-view";
import { lanternReach, postAt, SpectralLantern } from "./progression/spectral";
import { starlit, type StarlitPlaces } from "./progression/starlit";
import {
  easeAura,
  followsStars,
  splashBoost,
  talentPace,
} from "../race/talents";
import { GHOST_CHESTS, ghostStart } from "./progression/spectral-places";
import { SpectralView } from "./progression/spectral-view";
import { GhostFindService } from "./progression/ghost-find.service";
import { LavaFindService } from "./progression/lava-find.service";
import { ClimbView } from "./progression/climb-view";
import { frostTreasureAt } from "./progression/frost-runs";
import {
  canyonChestAt,
  canyonDecks,
  canyonSurfaces,
  inCanyon,
} from "./canyon/canyon-layout";
import { canyonNpcs } from "./canyon/canyon-folk";
import { CanyonView } from "./canyon/canyon-view";
import { fairNpcs } from "./fair/fair-folk";
import { FAIR_GRASSLESS, FAIR_PRIZES, fairStrips } from "./fair/fair-layout";
import { type FairNews, HubFair } from "./fair/hub-fair";
import { waiterFigure } from "./gala/gala-folk";
import { hopStrips } from "./gala/gala-hops";
import { HubGala } from "./gala/hub-gala";
import { shopStrips } from "./forges/city-layout";
import { forgeNpcs } from "./forges/forge-folk";
import { applyForgeSky } from "./forges/forge-sky";
import { lavaPostBlocks } from "./progression/obsidian-places";
import { forgeStrips } from "./forges/foundry-layout";
import { railStrips, stationStrips } from "./forges/train-layout";
import { HubForges } from "./forges/hub-forges";
import { HubRiviera } from "./riviera/hub-riviera";
import {
  IXCALUNE_GRASSLESS,
  inIxcalune,
  ixcaluneChestAt,
  leapStrip,
} from "./ixcalune/ixcalune-layout";
import { ixcaluneNpcs } from "./ixcalune/ixcalune-folk";
import { IxcaluneView } from "./ixcalune/ixcalune-view";
import { toriiNpcs } from "./torii/torii-folk";
import { CARILLON } from "./torii/torii-layout";
import { HubToriis } from "./torii/hub-toriis";
import { HubRelay } from "./relay/hub-relay";
import { MUSEUM_GRASSLESS, inMuseum } from "./museum/museum-layout";
import { WING_GRASSLESS } from "./museum/cup-wing";
import { CupWingService } from "./museum/cup-wing.service";
import {
  HIDEOUT_STARTS,
  HubTreasures,
  treasureNpcs,
  treasureSpot,
} from "./treasures/hub-treasures";
import type { HuntEvent } from "./treasures/treasure-hunt";
import { TreasureService } from "./treasures/treasure.service";
import { TREASURES, TREASURE_GRASSLESS } from "./treasures/treasures";
import { relayNpcs } from "./relay/relay-folk";
import { RELAY_GRASSLESS } from "./relay/relay-layout";
import { WINDS_PRIZE } from "./relay/relay-winds";
import { LONE_PLACES } from "./canyon/lone-places";
import {
  brumevaseChestAt,
  brumevaseDecks,
  inBrumevase,
} from "./brumevase/brumevase-layout";
import { brumevaseNpcs } from "./brumevase/brumevase-folk";
import { BrumevaseView } from "./brumevase/brumevase-view";
import {
  golfBlocks,
  golfDecks,
  golfGrassless,
  inGolf,
} from "./golf/golf-layout";
import { golfNpcs } from "./golf/golf-folk";
import { GOLF_PRIZE, GolfRound, SPIT_PACE, spitOf } from "./golf/golf-round";
import { GolfView } from "./golf/golf-view";
import { BLACK_GRASSLESS, blackChestAt } from "./eastcoast/black-layout";
import { blackNpcs } from "./eastcoast/black-folk";
import { cargoNpcs } from "./eastcoast/cargo-folk";
import { cargoGrassless } from "./eastcoast/cargo-layout";
import { CARGO_PRIZE } from "./eastcoast/cargo-round";
import { EastCoast } from "./eastcoast/east-coast";
import { Canopy } from "./canopy/canopy";
import { canopyNpcs } from "./canopy/canopy-folk";
import { canopyDecks, canopyGrassless } from "./canopy/canopy-layout";
import { Airport } from "./airport/airport";
import { airportNpcs } from "./airport/airport-folk";
import { Balloons } from "./balloons/balloons";
import { balloonNpcs } from "./balloons/balloon-folk";
import { BALLOON_GRASSLESS } from "./balloons/balloons-layout";
import { Bayou } from "./bayou/bayou";
import { bayouNpcs } from "./bayou/bayou-folk";
import { BAYOU_GRASSLESS } from "./bayou/bayou-layout";
import type { RideHost, RideHud, RideId } from "./rides/ride";
import { AIRPORT_GRASSLESS } from "./airport/airport-layout";
import { Meteorite } from "./meteorite/meteorite";
import { Stadium } from "./stadium/stadium";
import { stadiumNpcs } from "./stadium/stadium-folk";
import { STADIUM_GRASSLESS, STADIUM_ID } from "./stadium/stadium-layout";
import { DestructionMode } from "../arena/destruction";
import { meteoriteNpcs } from "./meteorite/meteorite-folk";
import { METEORITE_GRASSLESS } from "./meteorite/meteorite-layout";
import { Orrery } from "./orrery/orrery";
import { orreryNpcs } from "./orrery/orrery-folk";
import { ORRERY_GRASSLESS, STARS } from "./orrery/orrery-layout";
import { STAR_PRIZE } from "./orrery/orrery-round";
import { CHIME_PRIZE } from "./canopy/canopy-round";
import { Dam } from "./dam/dam";
import { damNpcs } from "./dam/dam-folk";
import { DAM_SPOTS, damDecks, damGrassless } from "./dam/dam-layout";
import { Beach } from "./beach/beach";
import { beachNpcs } from "./beach/beach-folk";
import { beachGrassless } from "./beach/beach-layout";
import { LEAP_TOLD, TOWEL_PRIZE } from "./beach/beach-run";
import { Frogs } from "./frogs/frogs";
import { type CoasterHud, EXIT } from "./kermesse/coaster";
import { Kermesse } from "./kermesse/kermesse";
import { FLOOR } from "./kermesse/kermesse-layout";
import { kermesseNpcs } from "./kermesse/kermesse-folk";
import { KERMESSE_GRASSLESS } from "./kermesse/kermesse-layout";
import { frogsNpcs } from "./frogs/frogs-folk";
import { frogsGrassless } from "./frogs/frogs-layout";
import { DRUM_PRIZE } from "./frogs/frogs-round";
import { RUN_TIME, SLIDE_PRIZE, SLIDE_TOLD } from "./dam/dam-run";
import {
  WORM_GRASSLESS,
  inSandworm,
  sandwormBlocks,
} from "./sandworm/sandworm-layout";
import { sandwormNpcs } from "./sandworm/sandworm-folk";
import { CARAVAN_PRIZE, DuneRun } from "./sandworm/sandworm-run";
import { SandwormView } from "./sandworm/sandworm-view";
import {
  grottoBlocks,
  grottoTop,
  inGrotto,
  keepGrottoCamera,
  underVault,
} from "./grotto/grotto-layout";
import { GrottoView } from "./grotto/grotto-view";
import { KartStuds } from "./progression/kart-studs";
import { ClimbService } from "./progression/climb.service";
import { CLIMB_WALLS } from "./progression/climb-places";
import { climbNpcs } from "./progression/climb-folk";
import { CLIMB_SITES, onMap, wayOf } from "./progression/climb-sites";
import { ClimbEvent, wallSpot } from "./progression/climber";
import type { ChallengeMarks } from "./challenges/challenge.service";
import {
  ChallengeStartMark,
  HubChallengeStarts,
} from "./challenges/hub-challenge-starts";
import {
  HEARTS_OVER_HEAD,
  HEARTS_SPRITE_TOP,
  HeartsArcPlacer,
  battleHeartsShown,
} from "../../shared/hearts-arc/hearts-arc";
import { CRAZY_BOX_RESPAWN, HubBattle, HubBattleHost } from "./race/hub-battle";
import { islandGamePowers, playIslandGame } from "./race/hub-arena-game";
import { VIRUS_BOX_RESPAWN } from "../arena/virus";
import type { ArenaMode } from "../arena/arena-mode";
import { HubArenaView } from "./race/hub-arena-view";
import { HeartBadges } from "../world/hearts";
import { MultiService } from "../multi/multi.service";
import {
  KART_FLAGS,
  KartLook,
  KartState,
  RaceSetup,
  ResumeMessage,
  packKart,
} from "../multi/multi-protocol";
import { HubOnlineRace } from "./race/hub-online-race";
import { HubOnlineArena, afterPartyEnd } from "./race/hub-online-arena";
import { OnlineItemsLink, OnlinePowers } from "./race/hub-online-items";
import {
  ERUPTION_LEAD,
  eruptMessage,
  eruptionAim,
  eruptionOf,
} from "./race/hub-online-volcano";
import { RemotePlayer } from "../multi/multi-session";
import { HubRemoteKarts } from "./hub-remote-karts";
import { type Tilt, easeTilt, flightPitch, groundTilt } from "./kart-tilt";
import { KartBuffer, KartSample } from "../multi/kart-buffer";
import {
  HubRace,
  HubRaceHost,
  HubRaceHud,
  COUNTDOWN_DURATION,
  LEVELS_APART,
  RACE_RESPAWN_DELAY,
} from "./race/hub-race";
import {
  ScoresCamera,
  ScoresMood,
  celebration,
  scoresMood,
} from "./race/scores-show";
import {
  DOME_LOOK,
  DOME_NEON_LOOK,
  DOME_PIT_LOOK,
  HubDome,
} from "./race/hub-dome";
import {
  HubKart3d,
  HubKartLights,
  SPRITE_BACK,
  setLanternGlows,
  setPilotDetail,
} from "./hub-kart3d";
import {
  CAMERA_EDGE_DROP,
  CAMERA_SLOPE_PROBE,
  CHASE_BACK,
  wallPull,
  CLOSE_BACK,
  CLOSE_HEIGHT,
  EYE_AHEAD,
  EYE_LOOK_DOWN,
  EYE_SHARE,
  HUB_VIEW_LABELS,
  HubCinema,
  HubView,
  cameraSlopePitch,
  hubViewFov,
  hubViewOf,
  nextHubView,
} from "./hub-camera";
import { Kart3dLook } from "../kart3d/kart3d";
import { DriftFx } from "../kart3d/drift-fx";
import {
  DEFAULT_EFFECTS,
  kart3dLookOf,
  lookStats,
} from "../../menu/menu-state.service";
import { CIRCUITS } from "../../menu/catalog";
import { crateFor } from "../world/item-crates";
import {
  SERIES_BONUS,
  SERIES_BOOST,
  TRAIL_HOPS,
  TrailHops,
  trailStrips,
} from "./trail-hops";
import { RACE_TREATS, treatPads, treatStrips } from "./race/race-treats";
import { COIN_BOOST, RaceCoins, TreatHops } from "./race/race-treats-view";
import { LANTERN_FOG, inFog, veilSky } from "./challenges/hub-fog-lights";
import {
  COURSE_TREATS,
  courseTreatStrips,
  standingHops,
} from "./challenges/course-treats";
import { PowerHost, Powers, PowersOptions } from "../world/powers";
import { Volcano } from "../world/volcano";
import { SurfacePlacer } from "../world/antigravity-place";
import { clearItems, powerSound } from "../race/kart-items";

/**
 * The hub: a vast low-poly island the player drives across freely (no laps, no
 * opponents yet). Its own loop (fixed 60 Hz physics, interpolated rendering) around the
 * same kart physics as the races (RacerService, on the island's terrain), the chase
 * camera, the island's chunks and props, a sky and the sea.
 */

ColorManagement.enabled = false;

const degToRad = MathUtils.degToRad;
const PHYSICS_STEP = 1000 / 60;
const MAX_FRAME_DELTA = 250;
const ISLAND = "assets/hub/island1/";
/**
 * A race whose start is this high over the island's ground (px) is raced in the air
 * (le Vaisseau alien's, in its ship): no dome raised on the ground under it
 */
const AIR_RACE = 300;
/** Wukong's grove's lanterns' warm light on the karts reaches this far past its floor (px) */
const LANTERN_GLOW_PAST = 220;

/** The glider's sounds: its sail opened, folded, taken up by a wind */
/** Sous un toit de halle : jusqu'à cette hauteur du sol (au-dessus : flight-roofs.ts) */
const HALL_DOOR = 90;
/** La part des sauts où un adversaire tente une figure, s'il en a le temps */
const AI_FIGURES = 0.4;
const GLIDE_SOUNDS = {
  opened: "kart-voile",
  closed: "kart-voile-replie",
  lifted: "kart-courant",
} as const;
const CAMERA_FOV = 100;
/** The regions kept loaded around the kart (map px) */
const REGIONS_AROUND = 5200;
/**
 * The regions are asked for this often (ms), around the kart and where it will be in
 * PREFETCH_LEAD ms at its speed (200cc and a boost: ~600 px ahead), so that they are
 * there before its chunks are built (no hole, even with a slow network); the far ones
 * dropped every DROP_EVERY ms
 */
const PREFETCH_EVERY = 250;
const PREFETCH_LEAD = 2500;
const DROP_EVERY = 2000;

/** The far pass: the coarse island, the sea and the sky (map px) */
const FAR_NEAR = 200;
/** The sea's surface under the island (px: the sea points are at 0) */
const SEA_LEVEL = -1;
/** Under this frame rate the discovery's mirror keeps its last image (hub-mirror.ts) */
const MIRROR_MIN_FPS = 40;
/**
 * The discovery's triangle: its ring round the kart on the screen (CSS px, a share of
 * the canvas's height within these bounds), flattened this much (lying on the ground)
 */
const POINTER_RING = 0.125;
const POINTER_RING_BOUNDS = [54, 100] as const;
const POINTER_FLAT = 0.78;
const pointerRadius = (height: number) =>
  Math.max(
    POINTER_RING_BOUNDS[0],
    Math.min(POINTER_RING_BOUNDS[1], height * POINTER_RING)
  );
const FAR_VIEW = 42_000;
/**
 * The landmarks are drawn in the near pass up to this share of its camera's reach
 * (their tops whole), the far pass drawing them on from the props' range
 */
const LANDMARK_NEAR_REACH = 0.85;
/** L'heure des vagues au départ de leur course (s) */
const WAVES_CLOCK = 1000;
/**
 * The chunks' building time per call (ms) while loading or teleporting (no frame to
 * keep smooth: the kart's chunk built at once), the profile's while driving
 */
const LOAD_BUILD_BUDGET = 40;
/** Le fond préparé pour sa course : tant de ms de suite, puis une image */
const READY_BUDGET = 14;
/** Le bas de la jauge de profondeur en course : le sol de la Cité engloutie */
const CITY_LOW = -235;
/** The fog: the island fades into the horizon far away */
/** The weather's particles with the light weather setting (share of the profile's) */
const LIGHT_WEATHER = 0.35;
/**
 * The fireflies drifting at dusk and at night on a lush decal and round it (Forêt
 * Potage's circuit, its forest of vegetables: hub-decals.ts hubDecalLush), whatever
 * the weather: their density (the weather's `fireflies`, hub-particles.ts)
 */
const LUSH_FIREFLIES = 0.9;
/**
 * They gather round its lights (hub-particles.ts gatherAt): `potageprop`'s leek lamps
 * (1) and gourd lanterns (64, tools/hub/potage_lights.py), at their bell or gourd,
 * this far from their foot toward their front (model units: LAMP_REACH,
 * LANTERN_REACH there). Those within LIGHTS_REACH px of the kart (the fireflies' box
 * and a light's pull), looked up again every LIGHTS_STEP px driven or LIGHTS_EVERY s
 * (a region loaded since)
 */
const FIREFLY_LIGHTS = "potageprop";
const FIREFLY_LIGHT_BITS: readonly (readonly [number, number])[] = [
  [1, 14],
  [64, 6.2],
];
const LIGHTS_REACH = 960;
const LIGHTS_STEP = 160;
const LIGHTS_EVERY = 2;
const NO_LIGHTS: readonly number[] = [];
/**
 * La Station orbitale : le kart sur son sol jusqu'à ça sous son niveau 0 (px), son
 * point sûr gardé tous les tant de pas ; tombé à ça sous son niveau 0 : la chute
 * dans le vide (px) ; le voile d'un téléporteur s'efface en tant (ms)
 */
const STATION_FLOOR = 8;
const STATION_SAFE_EVERY = 30;
const STATION_VOID = 160;
const VEIL_FADE = 450;
/** A teleport next to a tree or a building looks this far for a free place (px) */
const TELEPORT_SEARCH = 240;
/** ...and this far from any of them all round (the kart, its camera behind it: px) */
const TELEPORT_CLEARANCE = 24;
/** hubDebug.stele: the kart this far in front of the stele (px: on its road) */
const STELE_DEBUG_AWAY = 58;
/** The map's nearest ground to a point in the water: searched this far (px)... */
const LAND_SEARCH = 4000;
/** ...on rings this far apart (px) */
const LAND_STEP = 32;
/** The kart's shaking camera in an earthquake (px) */
const QUAKE_SHAKE = 7;
/**
 * px: Lava Works' rising lava's reach over its lane and its lamps (its spouts' blobs
 * thrown up, its bulbs): hidden with the bowl (hub-crater-cull.ts) under it
 */
const LAVA_BOWL_LIFT = 60;

/** The kart's sprite's middle over its foot (px: the mine's lanterns light it there) */
const KART_MIDDLE = 3.5;
/** The kart's sprite is never darker than this (night) */
const MIN_KART_LIGHT = 0.32;

const PLAYER_SPRITE_BACK = SPRITE_BACK;
/** A drifting 3D kart's turn into the bend (deg): the player's lean × its share */
const DRIFT_TURN = 45 * 0.65;
/**
 * A race's other kart farther than this from the camera (map px, ~15 karts' lengths):
 * a few px on screen, drawn without its effects, its pilot posed less often
 */
const KART_FAR = 250;
const AI_WHEELS = ["classique", "slick", "tout-terrain"];

/** The drift's side of a 3D kart: -1 left, 1 right, 0 straight */
function driftSideOf(direction: RotateDirection): number {
  if (direction === RotateDirection.left) {
    return -1;
  }
  return direction === RotateDirection.right ? 1 : 0;
}

/**
 * An AI's 3D look: mostly karts, now and then another vehicle (ai-vehicles.ts), its wheels
 * from its name (the same driver: the same look each race), its default effects
 */
function aiLook(driver: string): Kart3dLook {
  let hash = 0;
  for (const c of driver) {
    hash = (hash * 31 + c.codePointAt(0)) >>> 0;
  }
  return {
    driver,
    vehicle: aiVehicle(driver, hash),
    wheel: AI_WHEELS[(hash >> 3) % AI_WHEELS.length],
    accessory: null,
    effects: DEFAULT_EFFECTS,
  };
}

/** An AI's driver with its vehicle's small differences (its look's: aiLook) */
function aiDriver(driver: Driver): Driver {
  const { vehicle } = aiLook(driver.id);
  return new Driver({
    ...driver,
    stats: lookStats(driver.stats, { vehicle, tyres: "", gadget: "" }),
  });
}
const CAMERA_GROUND_SMOOTHING = 90;
const CAMERA_SLOPE_SMOOTHING = 180;
const CAMERA_GROUND_CLEARANCE = 3;
/**
 * The chase camera pulled toward the kart at a tunnel's mouth in a cliff (hub-tunnels.ts
 * mouthPull): the ground this far under it at least (px), and the pull let go of
 * over this long (ms) once the camera is in the tube
 */
const CAMERA_MOUTH_CLEAR = 1;
const CAMERA_MOUTH_RELEASE = 140;
/** The cinema camera this far over the water's level (its waves: px) */
const CINEMA_WATER = 5;
const LEAN_ANGLE = 45;
const LEAN_IN = 0.09;
const LEAN_OUT = 0.14;
const TRICK_SPIN_MS = 450;
/** Fallen in the water: put back on the last dry ground after this (ms) */
const RESPAWN_DELAY = 1600;
/** The last dry place is noted every this many ticks */
const SAFE_TICKS = 20;
/** ...this far from a circuit's gulf at least (px) */
const SAFE_CLEAR = 24;
/** ...nor this far out of the portals of a tunnel through a rock in the water (px) */
const SAFE_PORTAL = 60;
/**
 * ...but on a passage through a rock in the water (Valhalla's: an `open` tunnel, a
 * straight bridge out of each portal, up to ~210 px long): within this many px of its
 * axis, this far past its portals, the axis abreast of the kart (px)
 */
const PASSAGE_REACH = 240;
const PASSAGE_HALF = 40;
/** Le sol d'une île construite change sous le kart d'au moins ça (px) : reposé dessus */
const PLOT_STEP = 2;
/** Wading through the shallows (island.ts wadeAt, hub-wade.ts): how fast the kart sinks to its depth (ms) */
const WADE_SINK_SMOOTHING = 120;
/**
 * Out at sea: the kart drawn down to the sea's surface (its level and its waves,
 * under the sea's floor it rolls on), following it this fast (ms)
 */
const SEA_DROP_SMOOTHING = 80;
/** ...the waves calmed around it (hub-water.ts WAVE_CALM) this fast (ms) */
const SEA_CALM_SMOOTHING = 400;
/** px: another player's kart this close to the ground is on it */
const REMOTE_ON_GROUND = 3;
/** px : cabré d'un radian, de combien il monte pour garder ses roues arrière sur la route */
const REAR_LIFT = 2.2;
/** A kart not tilted */
const LEVEL: Tilt = { pitch: 0, roll: 0 };
/** The camera's rise and fall with the waves (ms) */
const WAVE_CAMERA_SMOOTHING = 380;
/** Out of a boss's arena's middle by this much (px): its fight can be called again */
const BOSS_LEAVE = 60;
/** ...offered from this far out of its ring (px) */
const BOSS_INVITE = 90;
/** A boss's arena made for the debug where the kart is (px: its radius) */
const DEBUG_ARENA_RADIUS = 200;
/** Destruction : la caméra derrière un survivant (px) */
const SPECTATE_BACK = 38;
const SPECTATE_UP = 20;
/**
 * The belvedere's shot (the prelude done, HubService.playPanorama): its time (ms); the
 * camera over the ledge (px behind its middle, over its floor), the points it looks
 * at in turn (px from the ledge: the village far to the north, the marsh, then down on
 * the hamlet at the ledge's foot, « Le Bout-du-Tunnel », its well: tools/hub/
 * prelude_island.py HAMLET_SQUARE), each so far under the ledge's floor (px)
 */
const BELVEDERE_TIME = 5200;
const BELVEDERE_EYE = { back: 30, up: 78 };
const BELVEDERE_VIEWS: readonly (readonly [number, number, number])[] = [
  [-300, -1300, 30],
  [400, -1250, 30],
  [445, -209, 50],
];

/** What the hub needs of the prelude (prelude/prelude.service.ts) */
export interface HubPrelude {
  /** Where a new start puts the kart (its basin), null: the island's spawn */
  spawn: { x: number; y: number; direction: number } | null;
  /** A character's lines now (its mentor's), null: its own */
  lines: (npc: string) => readonly string[] | null;
  /** Its tunnel's exit on the big island, reached within `exitReach` px */
  exit: { x: number; y: number };
  exitReach: number;
  /** The exit watched (the flyover not seen yet), told when reached */
  watchExit: boolean;
  exitReached: () => void;
  /** The basin never left: told when the kart is out of it */
  watchLeave: boolean;
  left: () => void;
}
/** Ground under this value is a wall (the races' WALL) */
const WALL = 0.05;
/** An arena game's hit (a spin, ms) */
const ARENA_GAME_SPIN = 1100;
/** Hit (a trap), or nobody at the wheel: it slows down, no control */
const SPIN_ACTIONS: Actions = {
  [MoveAction.no_move]: true,
  [MoveAction.no_turn]: true,
};
/** The belts' arrows at night: never darker than this share */
const MIN_BELT_LIGHT = 0.35;
/** A race's kart pushed (a bump, a blast): moved by steps of this at most (px) */
const PUSH_STEP = 4;
/** How long the renderer's notice shows (ms: its fading's, the page's styles) */
const NOTICE_TIME = 8000;
/** La carte graphique perdue : l'attente avant de reconstruire l'île (ms) */
const LOST_WAIT = 600;
/** Et au plus, tant que le navigateur refuse de la redonner (ms) */
const LOST_PATIENCE = 8000;
/** Bien moins avant de recharger la page, qui la retrouve (ms) */
const RELOAD_PATIENCE = 1500;
/** A race on the island: its ground loaded this far beyond its dome's box (px) */
const RACE_GROUND_MARGIN = 700;
/** A race's volcano: its smoke and fire puffs at most at once (a phone's budget) */
const VOLCANO_PUFFS = 70;
/**
 * A race launched waits this long at most for its opponents' 3D karts (ms: loaded
 * from the network the first time; their sprites shown meanwhile if late)
 */
const KARTS_LOAD_WAIT = 4000;
/** No key held (the karts waiting on the grid, carried, fallen) */
const NO_ACTIONS: Actions = {};
/** Un choc entre karts plus faible (l'élan échangé) ne s'entend pas */
const BUMP_HEARD = 0.12;
/** Au-dessus, le vaisseau alien et la Station orbitale : leur ronron (px) */
const SPACE_FROM = 1400;
/** Un pont de pierre : ses arches, à cette distance du kart au plus (px) */
const STONE_BRIDGE = ["bridgestone"];
const STONE_NEAR = 60;
/** Un animal rare s'entend d'aussi loin (px) */
const RARE_HEARD = 260;

export interface HubHud {
  site: IslandSite | null;
  biome: string;
  fps: number;
  /** The profile and the resolution now ("Tablette ×1.2") */
  profile: string;
  /** The island's hour ("07:30") */
  clock: string;
  /** The weather here ("Pluie"), its temperature (°C) */
  weather: string;
  temperature: number;
  /** The weather's icon, the wind: speed (km/h), its word, 1-5 bars */
  weatherIcon: string;
  wind: WindInfo;
  x: number;
  y: number;
  /**
   * While playing: the pipelines compiled at once (each a hitch's share) and the
   * frames over 50 ms (the FPS line, hub-compile-watch.ts)
   */
  compiles: number;
  hitches: number;
  /** The quality now (« Normale »: the profile's, a step lower while lowered) */
  quality: string;
  /** The log console's last lines (compiles, hitches, quality changes) */
  perfLog: PerfLine[];
}

/** A moment for the page to paint (the loading bar) before a long synchronous step */
const nextPaint = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

/**
 * The pipelines the last loading compiled, per renderer and profile (the next
 * loading's gauge: out of as many)
 */
const PIPELINE_COUNTS_KEY = "retro-ng-kart.hubPipelines";
/**
 * The first loading's guess (none kept yet: ~200 on the tablet's profile, WebGPU),
 * else the gauge full at once, its count growing as fast as its pipelines are made
 */
const PIPELINES_GUESS = 200;

function readPipelineCounts(): Record<string, number> {
  try {
    const raw = globalThis.localStorage?.getItem(PIPELINE_COUNTS_KEY);
    return raw ? (JSON.parse(raw) as Record<string, number>) : {};
  } catch {
    return {};
  }
}

/** The resolution found on this device, by profile and display settings */
const RESOLUTIONS_KEY = "retro-ng-kart.resolution.v3";

function readResolutions(): Record<string, FoundResolution> {
  try {
    const raw = globalThis.localStorage?.getItem(RESOLUTIONS_KEY);
    return raw ? (JSON.parse(raw) as Record<string, FoundResolution>) : {};
  } catch {
    return {};
  }
}

function writeResolution(key: string, { ratio, ceiling }: AdaptiveResolution) {
  // (an infinite ceiling: none written)
  const found = Number.isFinite(ceiling) ? { ratio, ceiling } : { ratio };
  try {
    globalThis.localStorage?.setItem(
      RESOLUTIONS_KEY,
      JSON.stringify({ ...readResolutions(), [key]: found })
    );
  } catch {
    // (no room: found again at the next game)
  }
}

function writePipelineCounts(counts: Record<string, number>) {
  try {
    globalThis.localStorage?.setItem(
      PIPELINE_COUNTS_KEY,
      JSON.stringify(counts)
    );
  } catch {
    // (no room: the gauge counts as it goes)
  }
}

/** La musique d'un défi s'éteint à son arrivée (s) */
const CHALLENGE_FADE = 0.8;

@Injectable({ providedIn: "root" })
export class HubService implements HubDebugHost {
  private racerService = inject(RacerService);
  private controls = inject(ControlsService);
  private audio = inject(AudioService);
  private settings = inject(SettingsService);
  private readonly i18n = inject(I18nService);
  private readonly customCups = inject(CustomCupService);
  readonly clock = inject(HubClockService);
  /** The kart's abilities: lent for a race that needs one, taken back after it */
  private readonly abilities = inject(AbilityService);
  private readonly isletSecrets = inject(IsletService);
  private readonly climbFinds = inject(ClimbService);
  /** The secret islets out at sea (islets/): drawn, and their one-time finds told */
  private isletsView: IsletsView | null = null;
  /** Le modèle de l'épave du galion, le temps de monter la scène */
  private wreckModel: Object3D | null = null;
  private stillFrom = 0;
  onIsletSecret: ((secret: IsletSecret) => void) | null = null;
  /** Told a treasure found on top of a marked wall: its name, its coins */
  onClimbTreasure: ((name: string, coins: number) => void) | null = null;
  /** La pièce du macareux pirate ramassée (progression.service.ts) */
  onRareCoin: ((coins: number) => void) | null = null;
  /** The zones whose relay is open (progression.service.ts): their crystal lit */
  private openRelays: ReadonlySet<string> = new Set();
  /**
   * The weapons' permits won (étape 3, challenge.service.ts): the player's objects
   * upgraded in the island's races played alone (school/weapon-school.ts boostFor)
   */
  private permits: PermitLevels = NO_PERMITS;
  /** The player's keys driving the island freely (an exam reads its object key) */
  private roamActions: Actions = {};
  private carnet = inject(CarnetService);
  private readonly steles = inject(HintSteleService);
  private readonly notices = inject(NoticeService);
  private drivers = inject(DriverService);
  /** An online party: the other players' karts, this one's sent to them */
  private multi = inject(MultiService);

  readonly loading = signal(true);
  /** The island's loading: how far (0-1), the step under way (the loading bar) */
  readonly loadProgress = signal({ value: 0, step: "Préparation du rendu" });
  private loadStep(value: number, step: string) {
    this.loadProgress.set({ value, step });
    // (the debug's detail of the loading: its steps' lengths, hubDebug.perfSweep)
    this.perf.step(step.split(" · ")[0] || "Premier dessin");
  }
  /**
   * A race run on the island itself (race/hub-race.ts): its HUD while it is run (null:
   * the island driven freely), its result once the player has done its laps
   */
  readonly raceHud = signal<HubRaceHud | null>(null);
  /** The player's objects kept in hand in this race (Hat Trick's talent: its slot) */
  readonly powerKept = signal(0);
  readonly raceResult = signal<RaceResult | null>(null);
  /**
   * An arena's game played on the island (survival, bomb...: race/hub-arena-game.ts)
   * seen and heard: its marks (the HUD's `markers`, their layer `arenaView.layer`),
   * its Geiger counter
   */
  readonly arenaView = new HubArenaView(() => this.audio);
  /** The race's slipstream: the player's gauge (0..1), the time of its last boost */
  /** Ce qui arrive sur le joueur sans qu'il le voie (app-threats), le plus proche d'abord */
  readonly raceThreats = signal<readonly Threat[]>([], { equal: sameThreats });
  readonly raceSlipstream = signal(0);
  readonly raceSlipstreamBoost = signal(0);
  readonly error = signal<string | null>(null);
  /**
   * A discreet word about the renderer (WebGPU's device lost: the island back on
   * WebGL), null: nothing to say
   */
  readonly rendererNotice = signal<string | null>(null);
  /** The wind's direction on screen (degrees clockwise from up: where it blows to) */
  readonly windArrow = signal(0);
  /**
   * The talking character near the kart, its bubble's line, on or fading out
   * (hub-talk.ts; the hub's page shows it, pages/hub/hub-talk)
   */
  readonly talk = signal<HubTalkShown | null>(null);
  /** Le commissaire de coupe tout près du kart (cup-hosts.ts ; null : aucun) */
  readonly cupHost = signal<string | null>(null);
  /** The bubble's element, moved over the character's head each frame (aimTalk) */
  talkSlot: HTMLElement | null = null;
  private talker: HubTalk | null = null;
  private talkerIsland: Island | null = null;
  private readonly talkHead = new Vector3();
  private readonly talkScratch = new Vector3();
  private readonly talkAt: TalkPoint = { x: 0, y: 0 };
  /** The island's view (hub-camera.ts; V cycles through them, kept in the settings) */
  readonly view = computed<HubView>(() =>
    hubViewOf(this.settings.settings().hubView)
  );
  /**
   * The teleport pad the kart has just driven onto (its race to start: the hub's page
   * launches it), null off the pads
   */
  readonly padEntered = signal<IslandSite | null>(null);
  readonly hud = signal<HubHud>({
    site: null,
    biome: "",
    fps: 0,
    profile: "",
    clock: "",
    weather: "",
    temperature: 0,
    weatherIcon: "",
    wind: windInfo(0),
    x: 0,
    y: 0,
    compiles: 0,
    hitches: 0,
    quality: "",
    perfLog: [],
  });

  private island: Island | null = null;
  /** The ground as the kart feels it: the island, a tunnel's floor once in it */
  private terrain: TunnelTerrain | null = null;
  private renderer: HubRenderer | null = null;
  /**
   * The island's renderer (WebGPURenderer: on WebGPU or its WebGL 2 backend, the
   * setting's or the debug flag's; its materials in TSL, hub-node-materials.ts),
   * made and initialised before the scene is built
   */
  private nodeRenderer: HubRenderer | null = null;
  /** Frames drawn (the new points drawn as sprites now and then) */
  private nodeFrames = 0;
  /** three/webgpu, loaded with the renderer (its points drawn as sprites) */
  private webgpu: ThreeWebGPUModule | null = null;
  /** WebGPU's device lost twice in a row: the WebGL 2 backend until reloaded */
  private deviceLost = false;
  /** La carte graphique déjà perdue : des sols peints plus légers */
  private lowMemory = lowMemoryKnown();
  /** Le démarrage en cours : un plus récent arrête l'ancien */
  private startTurn = 0;
  /** Le pilote et l'endroit du dernier démarrage (la carte perdue avant le kart) */
  private started: { driver: Driver; at?: HubReturn | null } | null = null;
  /** The scene's shaders compiling (the loading screen waits) */
  private compiling: Promise<unknown> | null = null;
  /**
   * The debug's sweep (hubDebug.perfSweep): the layers hidden, the pass left out of
   * the frames now; null: none (the game as always)
   */
  private sweep: { hide: readonly string[]; skip: SweepConfig["skip"] } | null =
    null;
  /** A sweep running (one at a time) */
  private sweeping = false;
  /** The resolution when the sweep began (given back at its end) */
  private sweepRatio: number | null = null;
  /** The loading's compile: its pipelines, its length (ms; hubDebug.perfSweep) */
  private loadCompile: { pipelines: number; ms: number } | null = null;
  /** The renderer's compiles, one after the other (compileNodes) */
  private compileQueue: Promise<unknown> | null = null;
  /** The measures of the debug (hubDebug.perf): the load, the frames' times */
  private readonly perf = new HubPerf();
  /** What the renderer compiles while playing (the FPS line, hubDebug.compiles) */
  private readonly compileWatch = new HubCompileWatch();
  private scene: Scene | null = null;
  private camera: PerspectiveCamera | null = null;
  private chunks: Chunks | null = null;
  private props: HubProps | null = null;
  /** Les ombres au sol des décors (hub-shadows.ts) */
  private shadows: HubShadows | null = null;
  /** The grass around the kart, moving with the wind */
  private grass: HubGrass | null = null;
  /** The farms' crops in relief around the kart (hub-crops.ts) */
  private crops: HubCrops | null = null;
  /** The tall crops (maize, sunflowers: their own mesh, hub-crops.ts) */
  private tallCrops: HubCrops | null = null;
  /** The kart's trail laying the grass, the crops, the small plants down */
  private trample: TrampleTrail | null = null;
  private sky: HubSky | null = null;
  private readonly cloudWeather: CloudWeather = {
    clouds: 0,
    front: 0,
    color: new Color(),
    day: 1,
    shown: 1,
    windAngle: 0,
    windStrength: 0,
  };
  /** La pluie demandée par `hubDebug.pluie()` : son créneau (hub-weather.ts) */
  private rainTest: Forecast | null = null;
  private readonly skyState = createSkyState();
  private readonly kartLight = new Color();
  /** The player's kart's own: in the mine, by its lanterns (hub-lamps.ts) */
  private readonly playerLight = new Color();
  /** Where the chase camera looks (the kart, ahead of it) */
  private readonly lookTarget = new Vector3();
  private readonly viewDir = new Vector3();
  private profile: HubProfile = HUB_PROFILES.desktop;
  private resolution = new AdaptiveResolution(1, 1);
  private weather: HubWeatherState | null = null;
  private readonly events = new WeatherEvents();
  /** The wind: its direction and speed (the grass, the leaves, the particles) */
  private readonly wind = new HubWind();
  private particles: HubParticles | null = null;
  /** The wind's white wisps in the sky (a windy weather) */
  private wisps: HubWindWisps | null = null;
  /** The rain's drops hitting the ground around the kart */
  private rainImpacts: HubRainImpacts | null = null;
  /** The fireflies' lights near the kart (their x, y in the scene), where and when
   * they were looked up (fireflyLights) */
  private lights: number[] = [];
  private lightsAt = [Number.NaN, Number.NaN, 0];
  /** What the kart stirs wading (spray, foam ring), its sprite's waterline */
  private wake: WadeWake | null = null;
  /** The mine's lanterns' real lights near the kart (hub-lamps.ts) */
  private lamps: HubLamps | null = null;
  /** Wukong's grove's paper lanterns' halos at night */
  private lampionHalos: HubLampionHalos | null = null;
  /** Lava Works' crater's light, sky and weather round the camera (hub-crater.ts) */
  private crater: HubCrater | null = null;
  /** Lava Works' bowl out of the camera's sight (hub-crater-cull.ts) */
  private craterCull: CraterCull | null = null;
  /** The robot factory's hall seen from inside: the outdoors' props not drawn */
  private hallCull: HallCull | null = null;
  /** ...its rings', its rising lava's and its belts' level in it (BowlLevel) */
  private ringsInBowl: BowlLevel = 0;
  private lavaInBowl: BowlLevel = 0;
  private lanesInBowl: BowlLevel = 0;
  /** The mine's bats taking off as the kart comes near (hub-mine-bats.ts) */
  private mineBats: MineBats | null = null;
  /** Gorge rouage's airship, seen by the notebook (hub-airship.ts) */
  private airship: HubAirship | null = null;
  /** Les animaux rares (rare/), l'index de leur biome (sa météo) */
  private rares: { animal: RareAnimal; biome: number }[] = [];
  /** Les espèces rares dont les sons sont chargés */
  private readonly rareLoaded = new Set<string>();
  /** Les bruitages (sounds/) : ceux du kart, des lieux ; le revêtement des routes */
  private readonly kartSounds = new KartSounds();
  private placeSounds = new PlaceSounds();
  private roadLooks: RoadLooks | null = null;
  /** Ce qui a déjà été annoncé de la course en cours (son départ, son dernier tour) */
  private raceTold: {
    race: HubRace;
    start: boolean;
    /** Le dernier tour commencé (ms de course), sa musique accélérée */
    last: number | null;
    fast: boolean;
  } | null = null;
  /** The island's mist, drawn by the shaders (hub-mist.ts) */
  private mist: HubMist | null = null;
  private wadeLine: WadeLine | null = null;
  /** The shallows' depth share under the kart (0: out of them), how deep it is drawn */
  private wade = 0;
  /** The water noise's loop (made the first time the kart wades), its volume set each tick */
  private waterNoise: { set(volume: number): void; stop(): void } | null = null;
  /** The UFOs' beeps, the missile alarm (a race's objects) */
  private readonly missileAlarm = new MissileAlarm();
  private readonly incoming = new IncomingCue();
  private sink = 0;
  /** Out at sea: how far under its floor the sea's surface is drawn there (px) */
  private seaDrop = 0;
  /** ...the share of the sea's waves calmed around it (0..1) */
  private seaCalm = 0;
  private markers: HubMarkers | null = null;
  private farScene: Scene | null = null;
  private farCamera: PerspectiveCamera | null = null;
  private farTerrain: FarTerrain | null = null;
  /** The island's landmarks, drawn far beyond the props (hub-landmarks.ts) */
  private landmarks: Landmark[] = [];
  private farLandmarks: HubLandmarks | null = null;
  /** Les arbres et les maisons au-delà des décors (hub-horizon.ts) */
  private horizonData: HorizonData | null = null;
  private horizon: HubHorizon | null = null;
  /** The coarse island is not drawn within this distance (the chunks are) */
  private hole = 0;
  /** An animal's discovery: its rear-view mirror (hub-mirror.ts), the toast it shows */
  private mirror: HubMirror | null = null;
  /** A touch screen: the main camera on the discovery while held (hub-focus.ts) */
  private readonly focus = new HubFocus();
  /** What it can look at: the last discovery, until when (performance.now) */
  private focusToast: CarnetToast | null = null;
  private focusUntil = 0;
  /** Its button's: the discovery's name, null: none to look at */
  readonly focusHud = signal<string | null>(null);
  private mirrorToast: CarnetToast | null = null;
  /** The animal found followed as it moves (the mirror's aim, the triangle's) */
  private readonly faunaTracker = new FaunaTracker();
  private faunaSeeds: FaunaSeedReader | null = null;
  /**
   * A place's discovery: the mirror's aim at it (hub-place-view.ts), the triangle's
   * (its point found: its mouth, not inside its tunnel)
   */
  private placeView: FaunaFocus | null = null;
  private readonly placeAim: FaunaFocus = { x: 0, y: 0, z: 0, radius: 1 };
  private readonly pointerRight = new Vector3();
  private readonly pointerForward = new Vector3();
  private readonly pointerAt = new Vector3();
  private water: HubWater | null = null;
  /** The laid circuits' traps and belts, built near them (hub-features.ts) */
  private features: HubFeatures | null = null;
  /** The boost pads on the long roads (hub-boost.ts) */
  private boostPads: HubBoostPads | null = null;
  /** The Vaisseau alien's, on its decks: every kart's, in a race too */
  private shipPads: HubBoostPads | null = null;
  /** Celles de la Station orbitale (dessinées avec elle) */
  private stationPads: HubBoostPads | null = null;
  /** Les planches et les mini-tremplins des courses (race/race-treats.ts) */
  private treatPads: HubBoostPads | null = null;
  private treatHops: TreatHops | null = null;
  /** Les pièces de la course en cours, s'il y en a */
  private coins: RaceCoins | null = null;
  /** Celles du défi en cours (challenges/course-treats.ts) */
  private courseCoins: RaceCoins | null = null;
  /** 0..1 : la brume d'un parcours aux lanternes, refermée peu à peu */
  private lanternFog = 0;
  /** Les bosses de la route et leurs pièces, en balade (trail-hops.ts) */
  private trail: TrailHops | null = null;
  /** Une série prise en l'air : son turbo à la réception */
  private trailTurbo = false;
  onTrailCoin: ((coins: number) => void) | null = null;
  /** Celles de la piste construite (archipel/) */
  private builtPads: HubBoostPads | null = null;
  /** A jump's glowing rings (Lava Works' over its ravine): a boost through each */
  private rings: HubRings | null = null;
  /**
   * Lava Works' rising lava over its low lane (hub-lava-rise.ts): where it floods,
   * its look; its phase forced from the console (hubDebug.lava; null: its cycle's)
   */
  private lavaRise: LavaRise | null = null;
  private lavaView: LavaRiseView | null = null;
  private lavaForced: LavaPhase | null = null;
  /** The decks' conveyor belts, two lanes swapping (Lava Works'): hub-lanes.ts */
  private lanes: HubLanes | null = null;
  /** The props driven onto: their chevrons (hub-platforms.ts) */
  private platforms: HubPlatforms | null = null;
  /** The decks along curved lines: their roadway, rails and piers (hub-decks.ts) */
  private decks: HubDecks | null = null;
  /** The city's sidewalks and lines (streets.json) */
  private streets: HubStreets | null = null;
  /** Les voitures qui roulent dans la ville (traffic/), hors des courses et des défis */
  private traffic: HubTraffic | null = null;
  private readonly trafficThings: Obstacle[] = [];
  private honkedAt = -Infinity;
  /** Le vaisseau mère du Vaisseau alien, dans le ciel (hub-mothership.ts) */
  private mothership: HubMothership | null = null;
  /** La Station orbitale cachée, son décor (hub-station.ts) et ses anneaux de boost */
  private station: HubStation | null = null;
  private stationRings: HubRings | null = null;
  /** Son dernier point sûr (le kart sur son sol : la chute dans le vide y ramène) */
  private stationSafe: {
    x: number;
    y: number;
    rotation: number;
    h: number;
  } | null = null;
  /** Le voile d'un téléporteur : sa dernière valeur, la fin de son fondu (ms) */
  private veilShown = 0;
  private veilFadeFrom = -Infinity;
  /** Le voile blanc d'un téléporteur sur l'écran (0..1 : hub-page) */
  readonly veil = signal(0);
  private featureList: HubCircuitFeatures[] = [];
  /** When the pause began (a spin-out waits with it) */
  private pausedAt = -1;
  private container: HTMLElement | null = null;
  /** The container's size followed (iOS settles it late after the screen turns) */
  private sizeWatch: ResizeObserver | null = null;
  private player: Racer | null = null;

  private animation = 0;
  private lastFrame = 0;
  private accumulator = 0;
  private ticks = 0;
  private lean = 0;
  /** The player's kart in 3D (the garage's look), over its sprite */
  private readonly kart3d = new HubKart3d();
  /** The 3D karts' lights (the island lights its own materials without any) */
  private kartLights: HubKartLights | null = null;
  /** A race's other karts in 3D (the AIs, the others' in a race together) */
  private readonly raceKarts = new Map<Racer, HubKart3d>();
  /** The 3D karts' drift smoke and sparks (the player's and the others') */
  private driftFx: DriftFx | null = null;
  /** This frame's step (s), for the 3D karts' animations */
  private frameDt = 0;
  private look: Kart3dLook | null = null;
  /** The angle the sprite shows the kart turned by (deg, + left): the headlights aim there */
  private viewTurn = 0;
  private cameraGround = 0;
  private cameraPitch = 0;
  /** The chase camera's pull toward the kart at a tunnel's mouth (px, 0: none) */
  private cameraPull = 0;
  /** The cinema view's shots */
  private readonly cinema = new HubCinema();
  /** The scores' camera (race/scores-show.ts) and when they began (performance.now) */
  private readonly scoresCamera = new ScoresCamera();
  private readonly introKart = { x: 0, y: 0, z: 0, heading: 0 };
  private scoresAt = 0;
  /** The boost's speed effects (world/speed-fx.ts): FOV, recoil, shake, lines */
  private readonly speedFx = new SpeedFx();
  private speedLines: SpeedLines | null = null;
  /** The boost's motion blur (render/motion-blur.ts; drawn only while it shows) */
  private motionBlur: MotionBlur | null = null;
  /** Safari : les images montrées une fois finies seulement (sinon des flashs noirs) */
  private finished: FinishedFrames | null = null;
  /** Its strength this frame (0: the frame straight to the screen) */
  private blurAmount = 0;
  /** The heat near the lava, followed smoothly (render/heat-haze.ts) */
  private readonly heat = new HeatFollower();
  /** The heat haze forced from the console (hubDebug.haze; null: the lava's) */
  private hazeForced: number | null = null;
  /**
   * The camera's heading as a kart's rotation (deg): the player's, but the cinema
   * view's own shots (the other karts' sprites turned to it); NaN: the player's
   */
  private cameraYaw = Number.NaN;
  /** Le boss ciblé par la caméra, sa dernière place (boss/boss-lock.ts) */
  private readonly bossLock = new BossLock();
  private readonly bossSeen = { bearing: 0, distance: 0 };
  /** Le bouton « Cibler » : ciblé ou non ; null : pas de combat, ou rien à cibler */
  readonly lockHud = signal<boolean | null>(null);
  /** Where the kart is put back after a fall (in a tunnel: on its floor) */
  private safe: HubReturn = { x: 0, y: 0, rotation: 0 };
  private fps = 0;
  private hudAt = 0;
  private prefetchAt = 0;
  private dropAt = 0;
  private running = false;
  private paused = false;
  /** The kart's last spin-out and fall felt by the pad */
  private feltSpin = -1;
  private feltFall = -1;
  /** Paused with the engine's sound stopped (the pause menu) */
  private silent = false;
  /** The sites entered by a teleport pad */
  private pads: IslandSite[] = [];
  /**
   * The pad the kart is on: a race starts only when it drives onto one (not when it
   * starts there, back from that race, or is taken there)
   */
  private onPad: IslandSite | null = null;
  /** The sites' doors (Toit Néon's tower: up onto its deck and back down) */
  private doors: HubDoors | null = null;
  /** The circuits raced on the island itself (races.json), the race run now */
  private races: HubRaceCourse[] = [];
  private race: HubRace | null = null;
  /** The pilots' tags over the karts of a race, a battle (shared/pilot-tags) */
  private pilotTags: PilotTags | null = null;
  set pilotTagLayer(layer: HTMLElement | null) {
    this.pilotTags = layer ? new PilotTags(layer) : null;
  }
  /**
   * What a tag shows beside the name: the place in a race, the hearts in a battle;
   * another arena game: the flag carried, the team's colour
   */
  private readonly tagHost: PilotTagsHost = {
    place: (racer) =>
      this.race && !this.race.rules.battle ? this.race.placeOf(racer) : null,
    hearts: (racer) =>
      this.race?.rules.battle?.game === "battle" ? racer.hearts : null,
    carrying: (racer) => this.raceGame()?.carries?.(racer) ?? false,
    team: (racer) => this.raceGame()?.teamColor?.(racer) ?? null,
  };
  /** The arena's game played on the island now (null: none, or the Bataille) */
  private raceGame(): ArenaMode | null {
    const race = this.race;
    return race instanceof HubBattle ? race.game : null;
  }
  /**
   * The arenas whose battle is played on the island itself (arenas.json; the battle
   * run as a race of the island: race/hub-battle.ts), the hearts over its karts
   */
  private arenas: HubArena[] = [];
  /**
   * The bosses' arenas (island.json's "bosses", boss/boss-catalog.ts), the ones open
   * (their zone's 3 challenges in bronze: the page's BossService), their marks on the ground; the
   * kart by one's ring: `bossEntered` (until it has left it), the page offers its fight
   */
  private bossArenas: BossArena[] = [];
  private bossOpen: string[] = [];
  private bossMarkers: BossMarkers | null = null;
  /** The challenges' courses on the island (gates, ramps, targets, the ghost) */
  private challengeCourses: HubChallengeCourses | null = null;
  /** The challenges' starts on the ground, the prelude's columns (by source) */
  private challengeStarts: HubChallengeStarts | null = null;
  private readonly startLists = new Map<
    string,
    readonly ChallengeStartMark[]
  >();
  /** The challenge run: its next gate, its ghost (ChallengeService) */
  private challengeMarks: ChallengeMarks | null = null;
  readonly bossEntered = signal<string | null>(null);
  /** The garage's accessory (the boss fights' health points) */
  private gadget = "";
  /** A boss fight's boss drawn: the serpent, Wukong */
  private serpentView: SerpentView | null = null;
  /** The prelude's fights drawn (prelude/guardian-view.ts, range-view.ts) */
  private guardianView: GuardianView | null = null;
  private standsView: StandsView | null = null;
  /** The prelude as prelude.service.ts tells it (none: no prelude, the old rules) */
  private prelude: HubPrelude | null = null;
  /**
   * Told when the kart is taken elsewhere (a relay, the map, the notebook, the
   * console...): the challenge on is given up (challenge.service.ts). Not for the
   * challenge's own moves (its start line), nor a door's stairs (a step of a drive)
   */
  onTravel: (() => void) | null = null;
  /** A challenge giver's lines now, if they change (challenge.service.ts), null: its own */
  giverLines: ((id: string) => readonly string[] | null) | null = null;
  /** The same for the villagers' quests, first (quests/quest.service.ts) */
  questLines: ((id: string) => readonly string[] | null) | null = null;
  /** The animals seen around the kart, as the notebook has them (a quest's) */
  onAnimals: ((animals: readonly FaunaSighting[]) => void) | null = null;
  /** The quests' things to draw (quests/hub-quests.ts), null: none */
  questMarks: QuestMarks | null = null;
  /** The weather Old Brumaire has announced (weather/hub-forecast.ts) */
  private readonly forecast = new ForecastKeeper();
  /** The teleport asked now is part of a drive (a door, a challenge's own move) */
  private driveMove = false;

  /** A teleport that is not a travel (onTravel not told): a door, a challenge's start */
  moveWithin(
    x: number,
    y: number,
    rotation?: number
  ): Promise<{ x: number; y: number } | null> {
    this.driveMove = true;
    try {
      return this.teleport(x, y, rotation);
    } finally {
      this.driveMove = false;
    }
  }
  /** The belvedere's flyover going on: its start, where, its end told */
  private panoramaShot: {
    start: number;
    at: { x: number; y: number; z?: number };
    resolve: () => void;
  } | null = null;
  private wukongView: WukongView | null = null;
  private bourbeuxView: BourbeuxView | null = null;
  /** Le combat du Kraken : sa mer, son dessin (boss/kraken-stage.ts) */
  private krakenStage: KrakenStage | null = null;
  private carpeStage: CarpeStage | null = null;
  private dragonView: AzureDragonView | null = null;
  private aigleView: AigleView | null = null;
  private kingView: RoiChampignonView | null = null;
  private colosseView: ColosseView | null = null;
  private titanView: TitanLaveView | null = null;
  private capitaineView: CapitaineView | null = null;
  private neonView: DjNeonView | null = null;
  private neonMusic: NeonTrack | null = null;
  private harvestView: MoissonneuseView | null = null;
  /** Son galion, là en balade aussi ; son modèle, le temps de monter la scène */
  private ghostShip: GhostShipView | null = null;
  private ghostModels: GhostShipModels | null = null;
  /** The eagle's rocks and spire, on the island all the time (boss/aerie.ts) */
  private aerieView: AerieView | null = null;
  private bossTold = false;
  /** La lueur de l'arène pendant un combat (0 … 1 : hub-light.ts setHubLight) */
  private fightGlow = 0;
  private hearts: HeartBadges | null = null;
  /** The race's item boxes and their objects (null: none, no race) */
  private powers: Powers | null = null;
  /** The ambience's loops, crossfaded from ground to ground */
  private readonly ambienceMix = new AmbienceMix();
  /** Le lecteur de musique (l'écran Musiques) : en balade, à la place de celle-ci */
  private readonly radio = inject(MusicPlayerService);
  /** La musique de l'île (engine/music), dans le style des réglages */
  private readonly music = new IslandMusic(
    () => this.audio.musicOutput(),
    () => this.settings.value.musicStyle,
    this.radio.band
  );
  /** Un boss dans ses dernières phases : sa musique a changé */
  private bossGallops = false;
  /** The animals' calls now and then */
  private readonly animalCalls = new AnimalCalls();
  private readonly skylarks = new Skylarks();
  /** The treants near the kart (found with the notebook's animals), their seeds, steps */
  private treantsNear: FaunaSighting[] = [];
  private readonly treantSeeds = new Map<string, number>();
  private readonly treantSteps = new TreantSteps();
  /** The race's volcano erupting (Jungle Volcanique's: world/volcano.ts) */
  private volcano: Volcano | null = null;
  private raceStarting = false;
  /** Une course se prépare (raceHud encore vide), « Rejouer » compris */
  readonly raceComing = signal(false);
  /** Its dome (and the last one, sinking back), its magnet carrying the karts back */
  private dome: HubDome | null = null;
  private oldDome: HubDome | null = null;
  private magnets: Magnets | null = null;
  /**
   * Drowned on the island (no race): the magnet carrying the kart out of the water
   * onto the nearest shore, its way (its start: performance.now ms), its magnets
   */
  private shoreCarry:
    | (CarryPath & { start: number; rotationFrom: number; rotationTo: number })
    | null = null;
  private shoreMagnets: Magnets | null = null;
  /** The player's keys of this step of the race (its sprite's view) */
  private raceInput: Actions | null = null;
  /** Where the kart was when the race was launched: put back there after it */
  private raceReturn: HubReturn | null = null;
  /** An online party's other karts (hub-remote-karts.ts), the players they follow */
  private remotes: HubRemoteKarts | null = null;
  private remotesOf: readonly RemotePlayer[] | null = null;
  /** The race run now together (an online party), null: alone, or none */
  private online: HubOnlineRace | null = null;
  /** An arena's game run together: its state told (the host), followed (a guest) */
  private onlineArena: HubOnlineArena | null = null;
  /**
   * The image comparison's view point shown (hub-debug-views.ts: the hub paused,
   * the hour, the weather, the wind held), null: none (the game as always)
   */
  private debugView: HubDebugView | null = null;

  /** Builds the hub in the container and starts driving (the driver chosen) */
  async start(container: HTMLElement, driver: Driver, at?: HubReturn | null) {
    this.stop();
    const turn = this.startTurn;
    const left = () => !this.running || turn !== this.startTurn;
    // (la page rechargée après une perte de la carte graphique : là où était le kart)
    const back = takeLostReturn<HubReturn>();
    at ??= back?.at;
    this.started = { driver, at };
    this.running = true;
    this.paused = false;
    this.silent = false;
    this.notices.onShown = this.noticeSound;
    this.container = container;
    if (typeof ResizeObserver !== "undefined") {
      this.sizeWatch = new ResizeObserver(() => this.resize());
      this.sizeWatch.observe(container);
    }
    this.loading.set(true);
    this.loadProgress.set({ value: 0, step: "Préparation du rendu" });
    this.error.set(null);
    this.perf.started();
    this.perf.step("Préparation du rendu");
    try {
      // (the island's renderer: the setting's, or the debug flag's; its TSL materials
      // installed before any of them is built)
      const plan = hubNodePlan(
        hubRendererFlag(
          globalThis.location?.search ?? "",
          globalThis.location?.hash ?? "",
          globalThis.sessionStorage?.getItem(HUB_RENDERER_KEY) ?? null
        ),
        this.settings.value.renderer,
        this.deviceLost
      );
      setHubNodes(null);
      await this.prepareNodeRenderer(plan, left);
      if (left()) {
        return;
      }
      this.loadStep(0.15, "Lecture de l'île");
      const island = await Island.load(ISLAND);
      if (island.info.id === "island1") {
        // (les îles construites de l'archipel, dans leurs cases de mer)
        for (const [k, { open }] of this.plotWorks.entries()) {
          if (open) {
            this.openPlot(island, k);
          }
        }
      }
      if (left()) {
        return;
      }
      this.island = island;
      this.applyProfile();
      this.weather = new HubWeatherState(island.info.biomes.map((b) => b.id));
      // (before the ground's materials: their shader paints the circuits' ground)
      // (its pages awaited at the loading's end: decoded and sent to the GPU under
      // the loading screen, not while playing)
      const decalPages = setHubDecals(
        ISLAND,
        island.info.decals,
        island.info.decalPages,
        this.lowMemory
          ? Math.min(this.profile.decalScale, LOW_MEMORY_DECALS)
          : this.profile.decalScale
      );
      setHubGlow(
        ISLAND,
        island.info.glow,
        PLOTS.map(({ x, y }) => ({ x, y, half: PLOT_SIZE / 2 }))
      );
      // (Wukong's grove lit by its paper lanterns at night: the karts and the boss
      // in their warm light there, hub-kart3d.ts)
      setLanternGlows(
        decodeBossArenas(island.info.bosses)
          .filter((arena) => arena.id === "wukong")
          .map((arena) => ({
            x: arena.x,
            y: arena.y,
            reach: arena.radius + LANTERN_GLOW_PAST,
          }))
      );
      setHubMaterials(this.profile.materialGrain);
      // (la course des vagues, à l'atoll : posée par le jeu, comme les îlots)
      if (
        island.info.id === "island1" &&
        !island.info.sites.some((site) => site.id === WAVE_RACE)
      ) {
        island.info.sites.push(waveSite());
      }
      // (le circuit miniature, dans sa clairière)
      if (
        island.info.id === "island1" &&
        !island.info.sites.some((site) => site.id === TINY_RACE)
      ) {
        island.info.sites.push(tinySite());
      }
      // (la course de la Cité engloutie : son arche sur la plage, face à la mer)
      if (
        island.info.id === "island1" &&
        !island.info.sites.some((site) => site.id === CITY_RACE)
      ) {
        island.info.sites.push(citySite(CITY_SHORE.h));
      }
      // (the sites' names on the signposts' arrows)
      // (but a site no signpost points to, Gorge rouage's race: not one of the
      // generator's SITES, whose order the arrows' names follow)
      setSignpostSites([
        ...island.info.sites
          .filter((site) => !site.unsigned)
          .map((site) => ({
            name: site.signName ?? site.name,
            kind: site.kind,
          })),
        ...(island.info.signNames ?? []).map((name) => ({
          name,
          kind: "village" as const,
        })),
      ]);
      this.loadStep(0.3, "Relief, lieux et circuits");
      [
        this.farTerrain,
        this.landmarks,
        this.horizonData,
        this.featureList,
        this.races,
        this.arenas,
        this.wreckModel,
        this.ghostModels,
      ] = await Promise.all([
        FarTerrain.load(ISLAND, island.info),
        loadLandmarks(ISLAND),
        loadHorizon(ISLAND),
        loadFeatures(`${ISLAND}features.json`),
        loadRaces(`${ISLAND}races.json`),
        loadArenas(`${ISLAND}arenas.json`),
        // (l'épave des îlots : dans la scène dès le départ, préparée avec le reste)
        island.info.id === "island1" ? IsletsView.loadWreck() : null,
        island.info.id === "island1" ? loadGhostShip() : null,
      ]);
      if (island.info.id === "island1") {
        this.races = [
          ...this.races,
          waveCourse(),
          tinyCourse(),
          cityCourse(),
          fairCourse(),
        ];
      }
      // (a new player: in the prelude's basin, prelude/prelude.service.ts)
      const spawn = at
        ? { x: at.x, y: at.y, direction: at.rotation }
        : (this.prelude?.spawn ?? island.info.spawn);
      this.loadStep(0.45, "Le sol autour du kart");
      await island.ensureAround(spawn.x, spawn.y, 2200);
      if (left()) {
        return;
      }
      this.loadStep(0.6, "Construction du décor");
      // (a frame for the bar: the scene is built in one go)
      await nextPaint();
      if (left()) {
        return;
      }
      // (the challenges' jumps' ramps: grounds the kart drives up, launched off
      // their lip, as the island's own platforms)
      island.info.platforms = [
        ...(island.info.platforms ?? []),
        ...challengeRamps(),
        // (the sky's small islands, reached under the glider's sail)
        ...(island.info.id === "island1"
          ? [
              ...HubAloft.surfaces(),
              ...HubSkyGarden.surfaces(),
              ...canyonSurfaces(),
              ...fairStrips(),
              leapStrip(),
              ...hopStrips(),
              ...treatStrips(),
              ...courseTreatStrips(),
              ...trailStrips(),
              ...forgeStrips(),
              ...shopStrips(),
              ...railStrips(),
              ...stationStrips(),
            ]
          : []),
      ];
      this.terrain = new TunnelTerrain(island);
      // (the secret islets, out at sea: grounds of the game's own)
      this.terrain.islets =
        island.info.id === "island1"
          ? new IsletGround((x, y) => this.water?.rideHeight(x, y) ?? SEA_LEVEL)
          : null;
      if (this.terrain.islets) {
        this.terrain.islets.folkGround = island.groundHeight(
          FISHERMAN.x,
          FISHERMAN.y
        );
      }
      this.terrain.crags = this.kartClimb.crags;
      this.terrain.frozen = this.studs.frozen;
      this.terrain.trail = island.info.id === "island1" ? tinyGround : null;
      this.terrain.nooks =
        island.info.id === "island1"
          ? {
              at: (x, y, level) => {
                for (const place of [
                  this.nooks,
                  this.tiny,
                  this.oldTree,
                  this.sanctuary,
                  this.fair,
                  this.riviera,
                  this.forges,
                ]) {
                  const top = place.at(x, y, level);
                  if (!Number.isNaN(top)) {
                    return top;
                  }
                }
                return grottoTop(x, y, level);
              },
            }
          : null;
      // (the trunks and towers on the sky's islands)
      this.terrain.perches =
        island.info.id === "island1"
          ? (x, y, level) =>
              aloftWall(x, y, level) || skyGardenWall(x, y, level)
          : null;
      // (back from a race in a tunnel: on its floor, not on the mountain over it)
      this.terrain.place(spawn.x, spawn.y, at?.tunnel);
      this.racerService.terrain = this.terrain;
      this.player = this.createPlayer(
        driver,
        spawn.x,
        spawn.y,
        spawn.direction
      );
      this.safe = {
        x: spawn.x,
        y: spawn.y,
        rotation: spawn.direction,
        tunnel: this.terrain.tunnel,
      };
      this.pads = island.info.sites.filter((site) => site.entry === "pad");
      this.bossArenas = islandBossArenas(island.info);
      this.steles.setSteles(decodeHintSteles(island.info.hintSteles));
      this.onPad = this.padAt(spawn.x, spawn.y);
      this.doors = new HubDoors(island.info.sites);
      this.doors.placed(spawn.x, spawn.y);
      this.padEntered.set(null);
      this.buildScene(container);
      this.syncBossMarkers();
      this.challengeCourses = new HubChallengeCourses(
        this.scene,
        (x, y) => island.heightAt(x, y),
        (x, y) =>
          island.pointLoaded(
            Math.floor(x / island.info.cell),
            Math.floor(y / island.info.cell)
          )
      );
      this.challengeCourses.openRelays = this.openRelays;
      this.challengeCourses.cupStand.news = this.customCups.last;
      this.challengeCourses.cupStand.inEnglish = () =>
        this.i18n.language() === "en";
      // (ce qu'on transporte est accroché au kart tel qu'il est dessiné)
      this.challengeCourses.kartFrame = (out) => this.kart3d.frame(out);
      // (l'enclume retombe : « ding »)
      this.challengeCourses.burden.onHit = (force) =>
        this.playGame("lieu-forge", 0.4 + 0.8 * force, 1.75 - 0.35 * force);
      // (the challenges' starts: their circles, the prelude's columns; compiled with
      // the rest, a witness triangle in each scene)
      this.challengeStarts = new HubChallengeStarts(
        this.scene,
        this.farScene,
        (x, y) => island.heightAt(x, y),
        (x, y) =>
          island.pointLoaded(
            Math.floor(x / island.info.cell),
            Math.floor(y / island.info.cell)
          )
      );
      for (const [source, marks] of this.startLists) {
        this.challengeStarts.set(source, marks);
      }
      // (the givers, the relays, the school's booth: their contact shadows too)
      this.shadows?.setFixed(this.challengeCourses.shadowCasters());
      // (the circuits' traps and belts: the races' code, on the island)
      const features = new HubFeatures(
        this.scene,
        this.featureList,
        this.featuresHost(),
        this.profile.featureRange
      );
      this.features = features;
      this.boostPads = new HubBoostPads(
        this.scene,
        island.info.boostPads ?? []
      );
      this.platforms = new HubPlatforms(
        this.scene,
        island.info.platforms ?? []
      );
      const cull = this.craterCull;
      // (les rubans des circuits : les tabliers dessinés courbés dessus, les loopings
      // et les routes tordues de la Station orbitale)
      const ribbons = this.featureList
        .flatMap((group) => (group.antiGravity ?? []).filter(isRibbon))
        .filter((ribbon) => ribbon.points.length >= 2)
        .map((ribbon) => prepareRibbon(ribbon));
      this.decks = new HubDecks(
        this.scene,
        this.farScene,
        [
          ...(island.info.decks ?? []),
          ...(island.info.id === "island1"
            ? [
                krakenPier(),
                ...ferryDecks(),
                ...canyonDecks(),
                ...brumevaseDecks(),
                ...golfDecks(),
                ...canopyDecks(),
                ...damDecks(),
              ]
            : []),
        ],
        (x, y) => island.biomeIndexAt(x, y),
        (mesh) => cull?.levelOfMesh(mesh) ?? 0,
        ribbons
      );
      if (island.info.id === "island1") {
        this.archipel = new HubArchipel(
          this.scene,
          this.decks,
          this.terrain,
          PLOTS.map((plot) => plotBase(plot)),
          {
            pads: (this.builtPads = new HubBoostPads(
              this.scene,
              [],
              true,
              MAX_PIECES * PLOTS.length
            )),
            features,
          },
          this.farTerrain
            ? new PlotsFar(
                this.farScene,
                this.farTerrain.mesh.material as Material
              )
            : null
        );
        for (const work of this.plotWorks) {
          work.far = work.open;
        }
        this.onArchipel?.();
      }
      this.station = island.info.station
        ? new HubStation(
            this.scene,
            this.farScene,
            island.info.station,
            this.decks.look
          )
        : null;
      // (the city's sidewalks and lines, in the decks' material)
      this.streets = island.streets
        ? new HubStreets(
            this.scene,
            island.streets,
            {
              height: (x, y) => island.groundHeight(x, y),
              loaded: (x, y) =>
                island.pointLoaded(
                  Math.floor(x / island.info.cell),
                  Math.floor(y / island.info.cell)
                ),
              biome: (x, y) => island.biomeIndexAt(x, y),
            },
            this.decks.look,
            this.profile.streetRange,
            this.profile.buildBudget / 3
          )
        : null;
      this.traffic =
        island.traffic && this.profile.traffic > 0
          ? new HubTraffic(
              this.scene,
              island.traffic,
              this.profile.traffic,
              this.profile.trafficRange,
              (x, y) => island.heightAt(x, y)
            )
          : null;
      this.stationRings = island.info.station
        ? new HubRings(this.scene, island.info.station.rings)
        : null;
      this.mothership = island.info.mothership
        ? new HubMothership(
            this.scene,
            this.farScene,
            island.info.mothership,
            this.decks.look
          )
        : null;
      this.shipPads = new HubBoostPads(
        this.scene,
        island.info.mothership?.boosts ?? [],
        true
      );
      this.stationPads = new HubBoostPads(
        this.scene,
        island.info.station?.boosts ?? [],
        true
      );
      if (island.info.id === "island1") {
        this.treatPads = new HubBoostPads(this.scene, treatPads());
        this.treatHops = new TreatHops(this.scene, [
          ...treatStrips(),
          ...trailStrips(),
          ...standingHops(),
        ]);
        this.courseCoins = new RaceCoins(
          this.scene,
          [],
          Math.max(
            ...Object.values(COURSE_TREATS).map(({ coins }) => coins.length)
          )
        );
        this.trail = new TrailHops(this.scene);
      }
      const rings = (island.info.decks ?? []).flatMap(
        (deck) => deck.rings ?? []
      );
      this.rings = new HubRings(this.scene, rings);
      this.ringsInBowl =
        cull && rings.length > 0
          ? least(
              rings.map(([x, y, z, size]) =>
                cull.levelOf(x, y, size, z + size, z - size)
              )
            )
          : 0;
      const rising = this.featureList.find((group) => group.lavaRise)?.lavaRise;
      this.lavaRise = rising ? new LavaRise(rising) : null;
      this.lavaView = this.lavaRise
        ? new LavaRiseView(
            this.scene,
            this.lavaRise,
            new Color().setRGB(
              island.info.lavaColor[0] / 255,
              island.info.lavaColor[1] / 255,
              island.info.lavaColor[2] / 255,
              LinearSRGBColorSpace
            )
          )
        : null;
      // (its sheet over the low lane, its lamps and spouts' blobs a little over it)
      const lavaTop =
        Math.max(rising?.high ?? 0, ...(rising?.lamps ?? []).map((p) => p[2])) +
        LAVA_BOWL_LIFT;
      this.lavaInBowl =
        cull && rising
          ? least(
              [...rising.lane, ...rising.lamps].map(([x, y]) =>
                cull.levelOf(x, y, rising.laneHalf + LAVA_BOWL_LIFT, lavaTop)
              )
            )
          : 0;
      this.lanes = new HubLanes(this.scene, island.info.decks ?? []);
      this.lanesInBowl = cull
        ? least(this.lanes.meshLevels((mesh) => cull.levelOfMesh(mesh)))
        : 0;
      // (a race on the island: its dome's wall too)
      this.racerService.obstacle = (racer, x, y) =>
        features.blocks(racer, x, y) ||
        (this.race?.blocks(racer, x, y) ?? false) ||
        this.kartClimb.into(racer, x, y) ||
        (this.golfView !== null && golfBlocks(racer, x, y)) ||
        this.eastCoast.blocks(racer, x, y) ||
        (this.sandwormView !== null && sandwormBlocks(racer, x, y)) ||
        this.canopy.blocks(racer, x, y) ||
        this.orrery.blocks(racer, x, y) ||
        this.dam.blocks(racer, x, y) ||
        this.beach.blocks(racer, x, y) ||
        this.frogs.blocks(racer, x, y) ||
        this.kermesse.blocks(racer, x, y) ||
        (this.grottoView !== null && grottoBlocks(racer, x, y)) ||
        (this.nookView !== null && this.nooks.blocks(racer, x, y)) ||
        this.tiny.blocks(racer, x, y) ||
        this.oldTree.blocks(racer, x, y) ||
        this.sanctuary.blocks(racer, x, y) ||
        this.fair.blocks(racer, x, y) ||
        this.riviera.blocks(racer, x, y) ||
        this.gala.blocks(racer, x, y, this.race?.course.id) ||
        this.forges.blocks(racer, x, y) ||
        lavaPostBlocks(racer, x, y) ||
        this.toriis.blocks(racer, x, y) ||
        this.relay.blocks(racer, x, y) ||
        this.treasures.blocks(racer, x, y) ||
        cupStandBlocks(racer, x, y) ||
        (this.ghostShip !== null &&
          shipBlocks(
            CAPITAINE_ARENA,
            racer,
            x,
            y,
            racer.h - CAPITAINE_ARENA.floor!
          ));
      this.loadStep(0.72, "Arrivée du kart");
      // (its 3D model awaited before the materials are compiled: else built after,
      // its own materials compiled at once in the first frames)
      let kartModel: Promise<unknown> = Promise.resolve();
      await new Promise<void>((resolve, reject) =>
        this.racerService.loadDesignElement(this.player).subscribe({
          next: (design) => {
            this.wadeLine = wadeSprite(design.material);
            this.scene?.add(design.obj);
            if (this.look) {
              kartModel = this.kart3d.show(this.player, this.look, true);
            }
            resolve();
          },
          error: reject,
        })
      );
      if (left()) {
        return;
      }
      this.loadStep(0.82, "Les environs");
      await nextPaint();
      if (left()) {
        return;
      }
      // The nearest chunks built before the first frame
      for (let k = 0; k < 40 && !this.chunks.ready(spawn.x, spawn.y); k++) {
        this.chunks.update(spawn.x, spawn.y, LOAD_BUILD_BUDGET);
      }
      this.streets?.update(spawn.x, spawn.y, LOAD_BUILD_BUDGET);
      this.props.update(spawn.x, spawn.y, true);
      // Every prop type's shader compiled now, not when it first comes near
      this.loadStep(0.88, "Textures du sol");
      await kartModel.catch(() => false);
      if (left()) {
        return;
      }
      // (the kart's lights in the scene before compiling: a light added later changes
      // every material's environment, all built and compiled again as they show)
      this.kartLights ??= new HubKartLights(this.scene);
      this.driftFx ??= new DriftFx(this.scene, new Vector3(0, 0, 1));
      this.perf.step("Graines de la faune, pages du sol");
      // (the creatures' seeds read on the GPU: its pass drawn once now, not at the
      // first animal found)
      // (a touch screen too: the focus looks at them, hub-focus.ts)
      this.faunaSeeds ??= new FaunaSeedReader();
      this.faunaSeeds.read(this.renderer, spawn.x, -spawn.y);
      // (the ground's pages: on the GPU before the first frame, their bindings with
      // them in the materials compiled)
      for (const page of await decalPages) {
        this.renderer.initTexture(page);
      }
      if (left()) {
        return;
      }
      // (one triangle of each of the ground's meshes, a road's ribbon among them,
      // compiled with the rest even where none is near: the prelude's basin)
      const groundSamples = this.chunks.samples(
        spawn.x,
        spawn.y,
        island.heightAt(spawn.x, spawn.y)
      );
      // (le grand fond : ses matières préparées avec celles de l'île)
      this.deep =
        island.info.id === "island1"
          ? new HubDeep(this.scene, this.deepSave, (news) => {
              const shot = deepNewsSound(news);
              if (shot) {
                this.playGame(shot.id, shot.volume, shot.rate);
              }
              this.onDeepNews?.(news);
            })
          : null;
      this.deep?.startAt(spawn.x, spawn.y);
      const deepSamples = this.deep?.samples() ?? null;
      if (deepSamples) {
        this.scene.add(deepSamples);
      }
      for (const sample of groundSamples) {
        this.scene.add(sample);
      }
      this.compileScene((compile) => this.props.compileAll(compile));
      // (compiled in the background, the loading screen waiting: its gauge filled
      // pipeline by pipeline)
      try {
        if (this.compiling) {
          await this.followCompile(this.compiling);
          this.compiling = null;
        }
      } finally {
        for (const sample of groundSamples) {
          sample.removeFromParent();
          sample.geometry.dispose();
        }
        deepSamples?.removeFromParent();
      }
      if (left()) {
        return;
      }
      this.perf.step("Miroir des découvertes");
      // (the discoveries' mirror drawn once now: its image and its resources made on
      // the GPU under the loading screen, not at the first discovery)
      if (this.mirror) {
        this.mirror.prime(this.renderer, this.scene, this.camera);
      } else if (this.motionBlur) {
        // (a touch screen, no mirror: the frame's own image drawn once the same way)
        const before = this.renderer.getRenderTarget();
        this.renderer.setRenderTarget(this.motionBlur.target);
        this.renderer.clear();
        this.renderer.render(this.scene, this.camera);
        this.renderer.setRenderTarget(before);
      }
      this.racerService.resetHeight(this.player);
      this.cameraGround = this.player.h;
      this.controls.setMode(ControlsType.keyboard);
      this.controls.setRacing(true);
      this.controls.bindTouching(this.renderer.domElement);
      this.audio.playSound(SoundKey.engine);
      this.kartSounds.reset();
      this.placeSounds = new PlaceSounds();
      const alerts = ITEM_ALERTS.map((kind) => ITEM_SOUNDS[kind].url);
      for (const url of [...readySounds(), ...alerts]) {
        void this.audio.buffer(url);
      }
      this.loadStep(1, "");
      this.compileWatch.loaded();
      this.loading.set(false);
      if (back) {
        this.rendererNotice.set("Rendu perdu : l'île a été rechargée");
        setTimeout(() => this.rendererNotice.set(null), NOTICE_TIME);
      }
      this.lastFrame = performance.now();
      this.animation = requestAnimationFrame(this.frame);
      // (the image comparison's commands; a view point asked by the URL)
      installHubDebug(this);
      const view = hubDebugViewFromUrl(
        globalThis.location?.search ?? "",
        globalThis.location?.hash ?? ""
      );
      if (view) {
        void this.showDebugView(view.name);
      }
    } catch (error) {
      if (left()) {
        return;
      }
      console.error(error);
      this.error.set("L'île n'a pas pu être chargée.");
      this.loading.set(false);
    }
  }

  /** The garage's look of the player's kart, shown in 3D (kept for the next start) */
  setLook(look: Kart3dLook) {
    this.look = look;
    this.audio.setPlayerVehicle(look.vehicle);
    if (this.player?.design && this.running) {
      void this.kart3d.show(this.player, look, true);
    }
  }

  /** The player's kart (the speedometer reads it), null before the island is there */
  kart(): Racer | null {
    return this.running ? this.player : null;
  }

  /** The island's description (null before it is loaded) */
  islandInfo() {
    return this.island?.info ?? null;
  }

  /** A file of the island's folder */
  islandAsset(name: string): string {
    return `${ISLAND}${name}`;
  }

  /**
   * The kart waits (the map, the pause menu open), or drives again. While paused the
   * physics, the island's clock and its weather stand still; `silent`: the engine too.
   */
  setPaused(paused: boolean, silent = false) {
    const player = this.player;
    if (paused) {
      // (the water noise hushed under the pause, back with the next tick's wading)
      this.waterNoise?.set(0);
    }
    if (paused && !this.paused) {
      this.race?.pauseKeys(performance.now());
      if (!this.online) {
        this.raiseResolution();
      }
    }
    // (a race together goes on for the others: the kart rolls on without its keys,
    // nothing waits)
    if (this.online) {
      this.pausedAt = -1;
    } else if (paused && !this.paused) {
      this.pausedAt = performance.now();
    } else if (!paused && this.paused && player && this.pausedAt >= 0) {
      // (a spin-out, its blinking after, wait with the pause)
      const waited = performance.now() - this.pausedAt;
      if (this.race) {
        // (a race: every kart's clocks, its start, its dome)
        this.race.shift(this.pausedAt, waited);
        this.dome?.shift(waited);
        this.powers?.shift(waited);
        this.coins?.shift(waited);
        this.volcano?.shift(waited);
      } else {
        if (player.spinUntil > this.pausedAt) {
          player.spinUntil += waited;
        }
        if (player.safeUntil > this.pausedAt) {
          player.safeUntil += waited;
        }
      }
      this.oldDome?.shift(waited);
      this.pausedAt = -1;
    }
    const wasPaused = this.paused;
    this.paused = paused;
    if (paused) {
      this.neonMusic?.hold();
    }
    if ((this.race || this.challengeTune) && paused !== wasPaused) {
      // (the race's music waits where it was, as the races' own pause; online too:
      // the race goes on for the others, but its music is hushed under the pause
      // menu's own, not played over it)
      if (paused) {
        this.audio.pauseSound(SoundKey.stageMusic);
        this.music.hush();
      } else {
        this.audio.resumeSound(SoundKey.stageMusic);
      }
    }
    if (paused && silent) {
      this.silent = true;
      this.kartSounds.reset();
      this.music.hush();
      this.audio.stopSound(SoundKey.engine);
      this.audio.stopSound(SoundKey.drift);
    }
    if (!paused) {
      // (no catching up the time spent on the map)
      this.lastFrame = performance.now();
      // (the first frames after it not judged by the resolution)
      this.resolution.settle();
      if (this.silent) {
        this.silent = false;
        if (this.running && this.player) {
          this.audio.playSound(SoundKey.engine);
        }
      }
    }
  }

  /**
   * Another driver (or other garage parts) on the kart: its sprite reloaded in place,
   * the island kept as it is
   */
  async setDriver(driver: Driver): Promise<void> {
    const player = this.player;
    if (!player || !this.scene) {
      return;
    }
    const old = player.design;
    player.driver = driver;
    player.name = driver.name;
    const design = await firstValueFrom(
      this.racerService.loadDesignElement(player)
    );
    if (this.player !== player || !this.scene) {
      design.material.dispose();
      return;
    }
    this.wadeLine = wadeSprite(design.material);
    this.scene.add(design.obj);
    // (its hitbox, so its size, may have changed: built again)
    if (this.look) {
      void this.kart3d.show(player, this.look, true);
    }
    if (old && old !== design) {
      old.obj.removeFromParent();
      old.material.dispose();
    }
  }

  /**
   * The kart taken to a point of the island (map px), if it can drive there: never
   * in the water or the lava (it would be stuck); next to a tree or a building, the
   * nearest free place. The place it went to, or null when refused.
   */
  async teleport(
    x: number,
    y: number,
    rotation?: number,
    free = false
  ): Promise<{ x: number; y: number } | null> {
    const island = this.island;
    const player = this.player;
    // (a race on the island: nobody leaves its dome)
    if (!island || !player || !island.inside(x, y) || this.race) {
      return null;
    }
    // (a travel: the challenge on given up, before anything waits)
    const travel = !this.driveMove;
    if (travel) {
      this.onTravel?.();
    }
    await island.ensureAround(x, y, 2200);
    if (!this.running || this.player !== player) {
      return null;
    }
    const spot = HubService.freeSpot(island, x, y);
    if (!spot) {
      return null;
    }
    this.leaveDeep();
    player.x = player.prevX = spot.x;
    player.y = player.prevY = spot.y;
    // (turned as asked: a challenge's start, facing its course)
    if (rotation !== undefined) {
      // (l'image d'avant aussi : arrêté par la pause, il resterait tourné comme avant)
      player.rotation = player.prevRotation = player.heading = rotation;
      player.angle = MathUtils.degToRad(rotation);
    }
    player.speed = 0;
    player.accelerationLevel = 0;
    player.fallStart = -1;
    this.letGo(player);
    this.shoreCarry = null;
    // (out of any tunnel: on the ground there, entered again by a portal)
    // (and under any platform: on the island's ground)
    if (this.terrain) {
      this.terrain.inside = -1;
      this.terrain.attend(island.heightAt(spot.x, spot.y));
    }
    this.racerService.resetHeight(player);
    this.cameraGround = player.h;
    this.safe = { x: spot.x, y: spot.y, rotation: player.rotation };
    this.onPad = this.padAt(spot.x, spot.y);
    this.doors?.placed(spot.x, spot.y);
    this.padEntered.set(null);
    // The ground and the props around it at once, the weather of the place
    for (let k = 0; k < 40 && !this.chunks.ready(spot.x, spot.y); k++) {
      this.chunks.update(spot.x, spot.y, LOAD_BUILD_BUDGET);
    }
    this.streets?.update(spot.x, spot.y, LOAD_BUILD_BUDGET);
    this.props.update(spot.x, spot.y, true);
    this.weather?.snap();
    this.hudAt = 0;
    // (the new place's first frames, its things made: not judged by the resolution)
    this.resolution.settle();
    this.kartSounds.reset();
    if (travel && !free) {
      this.playGame("lieu-teleporteur");
    }
    return spot;
  }

  /** L'archipel (archipel/) : les îles construites, leurs vues du ciel ; null : pas prêt */
  archipel: HubArchipel | null = null;
  /** Le nom d'une île construite (archipel.service.ts) */
  plotName: ((at: number) => string) | null = null;
  /** L'archipel prêt : ses îles enregistrées à poser (archipel.service.ts) */
  onArchipel: (() => void) | null = null;
  /** Ce qu'on veut voir sur chaque emplacement, ce qui reste à y refaire */
  private readonly plotWorks = PLOTS.map(({ coast }) => new PlotWork(coast));

  /** Autant d'îles à soi, les premières ; les autres emplacements restent la mer */
  ownPlots(count: number) {
    for (let k = 0; k < this.plotWorks.length; k++) {
      const work = this.plotWorks[k];
      if (k >= count) {
        this.closePlot(k);
      } else if (!work.open) {
        work.open = true;
        work.far = true;
        if (this.island?.info.id === "island1") {
          this.openPlot(this.island, k);
          work.fresh = true;
          work.setLand(work.plan, false);
        }
      }
    }
    this.archipel?.own(count);
  }

  /** Une île posée sur la mer */
  private openPlot(island: Island, k: number) {
    const { i, j } = plotCorner(island.info, PLOTS[k]);
    island.setPatch(PLOTS[k].id, i, j, () => this.plotRegion(island.info, k));
  }

  /** Une île de moins (en ligne : celles d'un ami, puis les siennes) : la mer revient */
  private closePlot(k: number) {
    if (!this.plotWorks[k].open) {
      return;
    }
    // (le kart dessus : ramené au ponton de la grande île)
    if (this.plotHere() === k && !this.race) {
      this.toPier(HOME);
    }
    const plot = PLOTS[k];
    this.plotWorks[k] = new PlotWork(plot.coast);
    setHubPlotGlow(k, []);
    const { island } = this;
    if (island?.info.id !== "island1") {
      return;
    }
    if (island.removePatch(plot.id)) {
      this.chunks.redo(plotBox(plot));
      this.propsMoved = true;
      this.grass?.invalidate();
      this.shadows?.invalidate();
    }
    this.water?.unshore(plotSea(island.info, plot));
  }

  /** Les décors d'une île enlevée, à retirer à l'image suivante */
  private propsMoved = false;

  /**
   * Une île telle qu'on la veut, tout de suite : une course y commence (une île reçue
   * d'un ami vient peut-être d'arriver)
   */
  settlePlot(k: number) {
    const { archipel, player } = this;
    const work = this.plotWorks[k];
    if (!archipel || !this.island || !player) {
      return;
    }
    // (un pas chacun : le sol, ce qui y pousse, la piste, l'image de loin, les rives)
    for (let step = 0; step < 8 && work.waiting(false); step++) {
      this.workOnPlot(k, player.x, player.y);
    }
  }

  /** L'île achetée sort de l'eau, sous la caméra de l'accueil */
  risePlot(k: number) {
    this.archipel?.far?.rise(k);
  }

  /**
   * Le terrain d'une île construite, refait aux images suivantes ; `live` : un geste en
   * cours, un autre terrain suit
   */
  setPlotLand(k: number, plan: LandPlan, live: boolean) {
    this.plotWorks[k].setLand(plan, live);
  }

  /** Ses décors, dessinés à l'image suivante (archipel/decor-tools.ts) */
  setPlotDecor(k: number, decor: readonly Decor[], held: Decor | null = null) {
    this.plotWorks[k].setDecor(decor, held);
  }

  /** Le terrain d'une île construite, les décors qui y tiennent */
  private plotRegion(info: IslandInfo, k: number) {
    const { plan, decor } = this.plotWorks[k];
    const land = landFor(plan);
    const kept = standing(decor, { land, pieces: plan.pieces });
    return plotRegion(info, PLOTS[k], land, kept);
  }

  /** Les îles construites refaites, un pas par image (rien à faire : rien) */
  private workOnPlots(x: number, y: number) {
    const { archipel, island } = this;
    if (!archipel || !island || this.chunks.busy) {
      return;
    }
    if (this.propsMoved) {
      this.propsMoved = false;
      this.props.update(x, y, true);
    }
    for (let k = 0; k < this.plotWorks.length; k++) {
      if (this.plotWorks[k].waiting(archipel.building)) {
        this.workOnPlot(k, x, y);
        return;
      }
    }
  }

  private workOnPlot(k: number, x: number, y: number) {
    const { archipel, island } = this;
    const work = this.plotWorks[k];
    const plot = PLOTS[k];
    if (work.land) {
      work.land = false;
      const [was, land] = [archipel.landAt(k), landFor(work.plan)];
      if (work.fresh || !sameLand(was, land)) {
        archipel.setLand(k, land);
        const before = island.patch(plot.id);
        const stood = this.stoodOn(k);
        if (island.refreshPatch(plot.id)) {
          const after = island.patch(plot.id);
          // (achetée à l'instant : tout son terrain, sur la mer)
          const box = before
            ? changedBox(island.info, plot, before, after)
            : plotBox(plot);
          if (box) {
            this.chunks.redo(box);
          }
          work.props = true;
          work.moved = true;
        }
        if (work.fresh) {
          work.shore = true;
        } else if (land.shore.some((d, at) => d < 0 !== was.shore[at] < 0)) {
          this.water.reshore([plotShore(island.info, plot, land)]);
        }
        work.fresh = false;
        work.planted = false;
        work.far = true;
        this.keepSafe(k, stood);
        return;
      }
    }
    if (work.planted) {
      work.planted = false;
      if (island.refreshPatch(plot.id)) {
        work.props = true;
      }
    }
    if (work.props) {
      work.props = false;
      // (le décor tenu, dessiné avec les autres)
      const { held } = work;
      const [row] = held ? decorProps(island.info, archipel.base, [held]) : [];
      this.props.hold(row ? islandProp(row) : null);
      this.props.update(x, y, true);
    } else if (work.rest) {
      work.rest = false;
      archipel.layTrack(k);
      // (ses lampes éclairent autour d'elles)
      const ground = { land: landFor(work.plan), pieces: work.plan.pieces };
      setHubPlotGlow(
        k,
        plotGlows(plotBase(plot), standing(work.decor, ground))
      );
      if (work.moved) {
        work.moved = false;
        this.grass?.invalidate();
        this.shadows?.invalidate();
      }
    } else if (work.far && !archipel.building) {
      work.far = false;
      const { info } = island;
      archipel.far?.lay(
        k,
        farPlot(
          info,
          plotBase(plot),
          island.patch(plot.id) ?? this.plotRegion(info, k),
          landFor(work.plan),
          standing(work.decor, {
            land: landFor(work.plan),
            pieces: work.plan.pieces,
          })
        )
      );
    } else if (work.shore && (archipel.far?.emerged(k) ?? true)) {
      work.shore = false;
      this.water.reshore([plotShore(island.info, plot, archipel.landAt(k))]);
    }
  }

  /** Le sol sous le kart posé sur cette île (px) ; null : il n'y est pas, ou en l'air */
  private stoodOn(k: number): number | null {
    const { archipel, island, player } = this;
    if (!player || this.race || archipel.aloft || this.plotHere() !== k) {
      return null;
    }
    const ground = island.heightAt(player.x, player.y);
    return island.isWater(player.x, player.y) ||
      Math.abs(player.h - ground) > PLOT_STEP
      ? null
      : ground;
  }

  /**
   * Le sol d'une île a changé, peut-être sous le kart (celle d'un ami qui construit ;
   * `stood` : sa hauteur d'avant) : reposé dessus, au pied du ponton s'il n'y a plus que
   * de l'eau ; et tombé à l'eau plus tard, il ne revient pas là où elle est montée
   */
  private keepSafe(k: number, stood: number | null) {
    const { archipel, island, player } = this;
    const { x, y } = this.safe;
    if (plotNear(x, y, archipel.count, 0) === k && island.isWater(x, y)) {
      this.safe = landing(PLOTS[k].id);
    }
    if (stood === null || !player) {
      return;
    }
    if (island.isWater(player.x, player.y)) {
      this.toPier(PLOTS[k].id);
    } else if (
      Math.abs(island.heightAt(player.x, player.y) - stood) > PLOT_STEP
    ) {
      this.terrain?.attend(island.heightAt(player.x, player.y));
      this.racerService.resetHeight(player);
      this.cameraGround = player.h;
    }
  }

  /** Le kart au pied de ce ponton, sans qu'on l'ait demandé */
  private toPier(dock: DockId) {
    const { x, y, rotation } = landing(dock);
    void this.teleport(x, y, rotation, true);
  }

  /** Le ponton de la navette où se trouve le kart ; null : aucun */
  dock(): DockId | null {
    const { archipel, player } = this;
    return archipel && player
      ? dockAt(player.x, player.y, archipel.count)
      : null;
  }

  /** L'île construite où est le kart, ou sur son ponton (son rang) ; -1 : aucune */
  plotHere(): number {
    const { archipel, player } = this;
    return archipel && player
      ? plotNear(player.x, player.y, archipel.count, PIER_REACH)
      : -1;
  }

  /**
   * L'accueil de l'archipel ouvert : ses cinq emplacements vus de très haut, le kart
   * laissé où il est, le jeu en pause. False : pas maintenant
   */
  async openPlots(): Promise<boolean> {
    if (!this.archipel || !this.player || this.race || this.online) {
      return false;
    }
    // (du fond de la mer, on remonte d'abord : au ponton de la grande île)
    if (this.inDeep()) {
      const { x, y, rotation } = landing(HOME);
      if (!(await this.teleport(x, y, rotation)) || !this.archipel) {
        return false;
      }
    }
    this.archipel.openHome();
    this.setPaused(true, true);
    return true;
  }

  /**
   * La construction de l'île de maintenant ouverte : le kart au pied de son ponton,
   * face à la piste (il y sera en sortant), le jeu en pause sous la caméra du ciel.
   * False : pas maintenant
   */
  async startBuilding(pieces: readonly Piece[]): Promise<boolean> {
    const { archipel } = this;
    if (!archipel || !this.player || this.race || this.online) {
      return false;
    }
    const { x, y, rotation } = landing(PLOTS[archipel.at].id);
    if (!(await this.teleport(x, y, rotation)) || !this.archipel) {
      return false;
    }
    archipel.open(pieces);
    this.setPaused(true, true);
    return true;
  }

  /** La construction, l'accueil fermés : la caméra du kart revient, le jeu repart */
  stopBuilding() {
    if (!this.archipel?.aloft) {
      return;
    }
    this.archipel.close();
    this.cinema.reset();
    this.setPaused(false);
  }

  /** Le kart posé sur la piste construite, à cette pose, prêt à l'essayer */
  tryTrack(pose: Pose) {
    const { archipel, player, terrain } = this;
    if (!archipel || !player || !terrain || this.race) {
      return;
    }
    const at = archipel.place(pose);
    player.x = player.prevX = at.x;
    player.y = player.prevY = at.y;
    player.rotation = player.prevRotation = player.heading = at.rotation;
    player.angle = MathUtils.degToRad(at.rotation);
    player.speed = 0;
    player.accelerationLevel = 0;
    player.fallStart = -1;
    player.airborne = false;
    player.vz = 0;
    this.letGo(player);
    this.shoreCarry = null;
    terrain.inside = -1;
    terrain.attend(at.h);
    this.racerService.resetHeight(player);
    this.cameraGround = player.h;
    this.safe = { x: at.x, y: at.y, rotation: at.rotation };
    this.stopBuilding();
  }

  /** Des pièces gagnées sur l'île (hub-page.component.ts) */
  playCoins() {
    this.playGame("course-piece");
  }

  /** Ce qu'on entend d'une petite quête (quests/quest-voices.ts) */
  playQuest(sound: { url: string; volume: number; rate: number }) {
    if (!this.silent) {
      this.audio.playFile(sound.url, sound.volume, sound.rate, "ambience");
    }
  }

  /** Un bruitage (sounds/game-sounds.ts) : sa part de volume, sa vitesse, dans `delay` s */
  private playGame(id: GameSoundId, volume = 1, rate = 1, delay = 0) {
    const sound = this.silent ? null : gameSound(id);
    if (sound) {
      this.audio.playFile(
        sound.url,
        sound.volume * volume,
        rate,
        "effects",
        delay
      );
    }
  }

  /** Ce qu'un lieu fait entendre à ce pas (null : rien) */
  private playShot(shot: GameShot | null) {
    if (shot) {
      this.playGame(shot.id, shot.volume, shot.rate);
    }
  }

  /** Le « 3, 2, 1 » d'un défi : le même son qu'au départ d'une course */
  countIn() {
    this.playGame("course-depart");
  }

  /** La musique d'un défi est lancée (celle de la balade se tait) */
  private challengeTune = false;

  /**
   * Un défi, un duel : sa musique, de son début, au signal de départ (le jeu est en
   * pause pendant le décompte) ; fini ou abandonné (null), elle s'éteint
   */
  challengeMusic(url: string | null) {
    if (url) {
      this.challengeTune = true;
      this.radio.library.heardFile(url);
      this.audio.setSound(SoundKey.stageMusic, soundOfFile(url));
      this.audio.stopSound(SoundKey.stageMusic);
      this.audio.setTempo(SoundKey.stageMusic, 1);
      if (this.paused) {
        this.audio.pauseSound(SoundKey.stageMusic);
      }
      this.audio.playSound(SoundKey.stageMusic);
    } else if (this.challengeTune) {
      this.challengeTune = false;
      this.audio.fadeSound(SoundKey.stageMusic, CHALLENGE_FADE);
    }
  }

  /** Le résultat d'un défi à l'écran : le kart roule sur sa lancée, sans personne */
  handsOff = false;

  /** The weapons' permits won (challenge.service.ts): the races' objects upgraded */
  setPermits(levels: PermitLevels) {
    this.permits = levels;
  }

  /**
   * The object key driving the island (a school's exam: school/exam-rules.ts): held,
   * Down held (aimed behind), the aim of a slide on the object button or the stick
   */
  objectKey(): { fire: boolean; back: boolean; aim: PowerAim | null } {
    const actions = this.paused ? {} : this.roamActions;
    return {
      fire: !!actions[MoveAction.object],
      back: !!actions[MoveAction.go_backward],
      aim: this.paused ? null : this.controls.aimPointer(),
    };
  }

  /** The kart hit off a race (an exam's shot, a pursuer): it spins out */
  spinPlayer() {
    const player = this.player;
    if (player && !this.race) {
      spinKart(player, performance.now());
    }
  }

  /** Le kart retenu sur sa ligne, son moteur à ce régime (0..1) ; null : il roule */
  private heldRev: number | null = null;

  /** Les Feux de Rustine : retenu (son régime), ou lâché (null) */
  holdPlayer(rev: number | null) {
    if (rev === null && this.heldRev !== null && this.player && !this.race) {
      this.player.rev = 0;
    }
    this.heldRev = rev;
  }

  /** L'accélérateur tenu, comme au départ d'une course */
  throttleHeld(): boolean {
    return !this.paused && this.controls.startThrottle();
  }

  /** Un départ donné sur l'île (les Feux) : son turbo, ou le moteur qui cale */
  giveStart(result: StartResult) {
    const player = this.player;
    if (player && !this.race) {
      applyStart(player, result, performance.now(), (racer, amount, time) =>
        this.racerService.setBonus(racer, amount, time)
      );
    }
  }

  /** Le feu d'artifice du carnet plein : dès que le kart roule de nouveau sur l'île */
  fairFireworks() {
    this.partyDue = true;
  }
  private partyDue = false;

  /** Le coup d'accélérateur de l'aspiration, hors d'une course (le Tapis volant) */
  draftPlayer() {
    if (this.player && !this.race) {
      this.racerService.setBonus(this.player, DRAFT_BOOST, DRAFT_BOOST_TIME);
    }
  }

  /** Une médaille gagnée à un défi : le leitmotiv du jeu */
  challengeWon() {
    this.music.win();
  }

  /** Les pièces et les tremplins d'un défi sur son parcours (null : retirés) */
  layCoins(id: string | null) {
    const platforms = this.terrain?.platforms;
    if (platforms) {
      platforms.playing = id;
    }
    this.courseCoins?.lay((id && COURSE_TREATS[id]?.coins) || []);
  }

  /** Celles qu'on y a prises */
  coinsTaken(): number {
    return this.courseCoins?.taken ?? 0;
  }

  /** A challenge's run as the island draws it (its next gate, its ghost), null: none */
  showChallenge(marks: ChallengeMarks | null) {
    // (une porte passée : la suivante est montrée, ou plus aucune après la dernière)
    const last = this.challengeMarks;
    if (
      marks &&
      last?.challenge === marks.challenge &&
      last.next >= 0 &&
      (marks.next > last.next || marks.next < 0) &&
      // (le cratère a ses propres notes)
      !marks.theme?.star &&
      !marks.theme?.balloon &&
      !marks.theme?.bayou
    ) {
      this.playGame("course-porte");
    }
    this.challengeMarks = marks;
    if (this.airport.follow(marks?.theme?.air ?? null)) {
      this.dropFromTour();
    }
    for (const shot of [
      this.meteorite.follow(marks?.theme?.star ?? null),
      this.balloons.follow(marks?.theme?.balloon ?? null),
      this.bayou.follow(marks?.theme?.bayou ?? null),
    ]) {
      if (shot) {
        this.playGame(shot.id, 1, shot.rate);
      }
    }
  }

  /**
   * The challenges' starts marked on the island from a source (the zones', the
   * prelude's lessons: hub-challenge-starts.ts), its medals: replaced
   */
  setChallengeStarts(source: string, marks: readonly ChallengeStartMark[]) {
    this.startLists.set(source, marks);
    this.challengeStarts?.set(source, marks);
  }

  /** The zones whose relay is open (progression.service.ts) */
  setOpenRelays(open: ReadonlySet<string>) {
    this.openRelays = open;
    if (this.challengeCourses) {
      this.challengeCourses.openRelays = open;
    }
  }

  /**
   * Where a teleport to (x, y) (map px) would put the kart, without moving it (the
   * map's check before its button): null in the water, the lava or off the island
   */
  async landAt(x: number, y: number): Promise<{ x: number; y: number } | null> {
    const island = this.island;
    if (!island || !island.inside(x, y)) {
      return null;
    }
    await island.ensureAround(x, y, 600);
    return this.island === island ? HubService.freeSpot(island, x, y) : null;
  }

  /**
   * The drivable ground nearest (x, y) (map px), searched out to `search` px (the
   * map's proposal for a point in the water or off the island); null when none
   */
  async nearestLand(
    x: number,
    y: number,
    search = LAND_SEARCH
  ): Promise<{ x: number; y: number } | null> {
    const island = this.island;
    if (!island) {
      return null;
    }
    const info = island.info;
    const cx = Math.min(Math.max(x, 0), (info.cols - 1) * info.cell);
    const cy = Math.min(Math.max(y, 0), (info.rows - 1) * info.cell);
    await island.ensureAround(cx, cy, search);
    if (this.island !== island) {
      return null;
    }
    const land = (px: number, py: number) =>
      island.inside(px, py) && !island.isWet(px, py);
    // (coarse rings first, then a free place there)
    const near = nearestFree(cx, cy, land, search, 0, LAND_STEP);
    return near ? HubService.freeSpot(island, near.x, near.y) : null;
  }

  /** The teleport pad at (x, y) (map px), if any */
  private padAt(x: number, y: number): IslandSite | null {
    return (
      this.pads.find((pad) => Math.hypot(pad.x - x, pad.y - y) < PAD_TRIGGER) ??
      null
    );
  }

  /** A drivable place at (x, y) or near it (a tree, a building in the way) */
  private static freeSpot(
    island: Island,
    x: number,
    y: number
  ): { x: number; y: number } | null {
    if (island.isWater(x, y)) {
      return null;
    }
    return nearestFree(
      x,
      y,
      (px, py) =>
        island.inside(px, py) &&
        !island.isWet(px, py) &&
        !island.solidAt(px, py),
      TELEPORT_SEARCH,
      TELEPORT_CLEARANCE
    );
  }

  /**
   * Where the kart is (to come back there after a race: in a tunnel, on its floor).
   * `drawn`: where it is drawn, for the maps (climbing Toit Néon's tower: on its
   * façade, not in its lane's corridor in the meadow, hub-climb.ts)
   */
  /**
   * The way to a map point (px) as seen on the screen: radians, 0 straight ahead (up
   * the screen), positive to the right; null without the kart (a challenge's arrow)
   */
  bearingTo(x: number, y: number): number | null {
    const obj = this.player?.design?.obj;
    if (!obj || !this.camera) {
      return null;
    }
    const m = this.camera.matrixWorld.elements;
    return faunaBearing(
      x - obj.position.x,
      -y - obj.position.y,
      this.pointerRight.set(m[0], m[1], m[2]),
      this.pointerForward.set(-m[8], -m[9], -m[10])
    );
  }

  /** The kart's height (px, the ground or deck it is on), for the map's readout */
  height(): number | null {
    return this.player ? this.player.h : null;
  }

  position(drawn = false): HubReturn | null {
    const player = this.player;
    if (!player) {
      return null;
    }
    // (au fond : sur l'île, il est à son passage)
    if (this.deep?.active) {
      return { ...this.deep.seaSpot, rotation: player.rotation };
    }
    const at = drawn
      ? this.features?.antiGravity()?.drawnAt(player.x, player.y, player.h)
      : null;
    return {
      x: at?.[0] ?? player.x,
      y: at?.[1] ?? player.y,
      rotation: player.rotation,
      tunnel: this.terrain?.tunnel,
    };
  }

  stop() {
    this.startTurn++;
    this.sizeWatch?.disconnect();
    this.sizeWatch = null;
    if (this.debugView) {
      this.releaseDebugView();
    }
    this.compileWatch.stop();
    this.running = false;
    this.radio.parked();
    if (this.deep?.active) {
      this.audio.setEngineDuck(1);
    }
    this.deep?.dispose();
    this.deep = null;
    this.rising = false;
    this.inDeep.set(false);
    this.deepRound.set(null);
    this.clearRace();
    // (left on a marked wall, or under its sail, in a free ride: not still the next time)
    this.letGo(this.player);
    this.oldDome?.dispose();
    this.oldDome = null;
    this.races = [];
    this.arenas = [];
    this.bossArenas = [];
    this.bossMarkers?.dispose();
    this.bossMarkers = null;
    this.carnet.clearToasts();
    this.steles.close();
    this.carnet.mirror.set(false);
    this.dropFocus();
    this.mirror?.dispose();
    this.mirror = null;
    this.mirrorToast = null;
    if (this.notices.onShown === this.noticeSound) {
      this.notices.onShown = null;
    }
    this.faunaTracker.stop();
    this.placeView = null;
    this.faunaSeeds?.dispose();
    this.faunaSeeds = null;
    if (this.animation) {
      cancelAnimationFrame(this.animation);
      this.animation = 0;
    }
    this.music.hush();
    this.audio.stopSound(SoundKey.engine);
    this.audio.stopSound(SoundKey.drift);
    this.controls.setRacing(false);
    this.controls.lookLocks = false;
    this.bossLock.reset();
    this.lockHud.set(null);
    this.racerService.terrain = null;
    this.racerService.ride = null;
    this.racerService.obstacle = null;
    this.racerService.course = null;
    this.terrain = null;
    this.features?.dispose();
    this.features = null;
    this.boostPads?.dispose();
    this.boostPads = null;
    this.shipPads?.dispose();
    this.shipPads = null;
    this.stationPads?.dispose();
    this.stationPads = null;
    this.treatPads?.dispose();
    this.treatPads = null;
    this.treatHops?.dispose();
    this.treatHops = null;
    this.courseCoins?.dispose();
    this.courseCoins = null;
    this.trail?.dispose();
    this.trail = null;
    this.platforms?.dispose();
    this.platforms = null;
    this.mothership?.dispose();
    this.mothership = null;
    this.station?.dispose();
    this.station = null;
    this.stationRings?.dispose();
    this.stationRings = null;
    this.stationSafe = null;
    this.archipel?.dispose();
    this.archipel = null;
    this.builtPads?.dispose();
    this.builtPads = null;
    this.decks?.dispose();
    this.streets?.dispose();
    this.streets = null;
    this.traffic?.dispose();
    this.traffic = null;
    this.rings?.dispose();
    this.rings = null;
    this.challengeCourses?.dispose();
    this.challengeCourses = null;
    this.challengeStarts?.dispose();
    this.challengeStarts = null;
    this.panoramaShot?.resolve();
    this.panoramaShot = null;
    this.challengeMarks = null;
    this.airport.follow(null);
    this.meteorite.play = null;
    this.balloons.play = null;
    this.bayou.play = null;
    this.lavaView?.dispose();
    this.lavaView = null;
    this.lavaRise = null;
    this.lanes?.dispose();
    this.lanes = null;
    this.decks = null;
    this.chunks?.dispose();
    this.props?.dispose();
    this.shadows?.dispose();
    this.shadows = null;
    this.farLandmarks?.dispose();
    this.farLandmarks = null;
    this.horizon?.dispose();
    this.horizon = null;
    this.grass?.dispose();
    this.grass = null;
    this.crops?.dispose();
    this.crops = null;
    this.tallCrops?.dispose();
    this.tallCrops = null;
    this.trample = null;
    this.particles?.dispose();
    this.particles = null;
    this.wisps?.dispose();
    this.wisps = null;
    this.rainImpacts?.dispose();
    this.rainImpacts = null;
    this.wake?.dispose();
    this.wake = null;
    setHubHeadlights(0, 0, 0, 0, 0, 0, 0, 0, 0, false);
    this.lamps?.dispose();
    this.lamps = null;
    this.lampionHalos?.dispose();
    this.lampionHalos = null;
    this.crater?.dispose();
    this.crater = null;
    this.craterCull = null;
    this.hallCull = null;
    this.mineBats?.dispose();
    this.mineBats = null;
    this.airship = null;
    for (const { animal } of this.rares) {
      animal.dispose();
    }
    this.rares = [];
    this.isletsView?.dispose();
    this.isletsView = null;
    this.aloft.hide();
    this.skyGarden.hide();
    this.kartClimb.dispose();
    this.nookView?.dispose();
    this.nookView = null;
    this.obsidianView?.dispose();
    this.obsidianView = null;
    this.canyonView?.dispose();
    this.canyonView = null;
    this.brumevaseView?.dispose();
    this.brumevaseView = null;
    this.golfView?.dispose();
    this.golfView = null;
    this.sandwormView?.dispose();
    this.sandwormView = null;
    this.ixcaluneView?.dispose();
    this.ixcaluneView = null;
    this.eastCoast.dispose();
    this.canopy.dispose();
    this.orrery.dispose();
    this.meteorite.dispose();
    this.airport.dispose();
    this.stadium.dispose();
    this.balloons.dispose();
    this.bayou.dispose();
    this.dam.dispose();
    this.beach.dispose();
    this.frogs.dispose();
    this.kermesse.dispose();
    this.grottoView?.dispose();
    this.grottoView = null;
    this.spectralView?.dispose();
    this.spectralView = null;
    this.lantern.leave();
    this.ghostShip?.dispose();
    this.ghostShip = null;
    this.tiny.hide();
    this.oldTree.hide();
    this.sanctuary.hide();
    this.fair.hide();
    this.riviera.hide();
    this.gala.hide();
    this.forges.hide();
    this.toriis.hide();
    this.relay.hide();
    this.treasures.hide();
    this.aerieView?.dispose();
    this.aerieView = null;
    this.mist?.dispose();
    this.mist = null;
    this.wadeLine = null;
    this.wade = 0;
    this.waterNoise?.stop();
    this.waterNoise = null;
    this.sink = 0;
    this.seaDrop = 0;
    this.seaCalm = 0;
    this.markers?.dispose();
    this.markers = null;
    this.weather = null;
    this.chunks = null;
    this.props = null;
    this.sky?.dispose();
    this.water?.dispose();
    this.clock.save();
    this.sky = null;
    this.water = null;
    this.farTerrain?.dispose();
    this.farTerrain = null;
    this.farScene = null;
    this.farCamera = null;
    this.kart3d.dispose();
    for (const kart of this.raceKarts.values()) {
      kart.dispose();
    }
    this.raceKarts.clear();
    this.kartLights?.dispose();
    this.kartLights = null;
    this.shoreMagnets?.dispose();
    this.shoreMagnets = null;
    this.shoreCarry = null;
    this.driftFx?.dispose();
    this.driftFx = null;
    if (this.player?.design) {
      this.player.design.material.dispose();
      this.player.design.obj.removeFromParent();
    }
    this.racerService.disposeRacerGeometries();
    this.player = null;
    this.remotes?.dispose();
    this.remotes = null;
    this.remotesOf = null;
    this.finished?.dispose();
    this.finished = null;
    this.renderer?.dispose();
    this.renderer?.domElement.remove();
    this.renderer = null;
    this.speedLines?.dispose();
    this.speedLines = null;
    this.motionBlur?.dispose();
    this.motionBlur = null;
    this.blurAmount = 0;
    this.heat.reset();
    this.nodeRenderer = null;
    this.webgpu = null;
    this.compiling = null;
    this.compileQueue = null;
    setHubNodes(null);
    this.scene = null;
    this.camera = null;
    this.island = null;
    disposeHubDecals();
    disposeHubGlow();
    setLanternGlows([]);
    disposeHubMaterials();
    disposeSignpostSites();
  }

  resize() {
    const container = this.container;
    if (!container || !this.renderer || !this.camera) {
      return;
    }
    // (a container of no size — hidden, a window shrunk to nothing — : the
    // renderer's textures would be invalid, every frame an error; kept as they are)
    if (!container.clientWidth || !container.clientHeight) {
      return;
    }
    this.camera.aspect = container.clientWidth / container.clientHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(this.pixelRatio());
    this.renderer.setSize(container.clientWidth, container.clientHeight);
  }

  // ---- Building ----

  private createPlayer(
    driver: Driver,
    x: number,
    y: number,
    direction: number
  ): Racer {
    return new Racer({
      driver,
      name: driver.name,
      ai: null,
      tint: null,
      rotation: direction,
      x,
      y,
      z: CAMERA_HEIGHT,
      angle: 0,
      driftDirection: RotateDirection.front,
      accelerationLevel: 0,
      speed: 0,
      ground: 1,
      groundBeforeJump: 1,
      zBeforeJump: 0,
      status: RacerStatus.normal,
      driftingTime: -1,
      canJump: true,
      rotateDirection: RotateDirection.front,
      bonus: 1,
      bonusTimeout: null,
      design: null,
      points: 0,
      nbCheckpoint: 0,
      checkpoint: null,
      turn: 0,
      totalTime: 0,
      receivedItems: [],
      totalItems: [],
      difficulty: ROAM_CLASS,
    });
  }

  /** The resolution: the retro one, else the profile's following the frame rate */
  private pixelRatio(): number {
    if (this.settings.value.retroPixels && this.container) {
      return RETRO_LINES / Math.max(1, this.container.clientHeight);
    }
    return capPixelRatio(
      Math.min(window.devicePixelRatio, this.resolution.ratio),
      this.container
    );
  }

  /** The quality now, as a word (the frame counter's) */
  private qualityNow(): string {
    return qualityLevel(this.profile.id, this.resolution.lowered);
  }

  /** The profile and the resolution following it (at the start) */
  private applyProfile() {
    const { hubProfile: choice, viewDistance, farModels } = this.settings.value;
    const profile = withDistances(hubProfile(choice), viewDistance, farModels);
    this.profile = profile;
    setPilotDetail(profile.pilots);
    this.resolution = this.adaptiveResolution(profile);
  }

  /**
   * The resolution following the frame rate: from the profile's, up to the screen's own
   * when the display's option lets it (maxSharpness: a new key, the v0.1.41 default
   * « screen » left behind), down to the profile's floor
   */
  private adaptiveResolution(profile: HubProfile): AdaptiveResolution {
    const start = Math.min(window.devicePixelRatio, profile.pixelRatio);
    const { maxFps, maxSharpness, adaptiveResolution } = this.settings.value;
    // (not adaptive: the profile's, never changed)
    if (adaptiveResolution === "off") {
      return new AdaptiveResolution(start, start);
    }
    const cap = fpsCap(maxFps, profile.maxFps);
    return new AdaptiveResolution(
      start,
      Math.min(start, profile.minPixelRatio),
      maxSharpness === "screen" ? window.devicePixelRatio : start,
      // (aimed at 60 frames a second at most: beyond, the frames are a bonus)
      cap > 0 ? Math.min(cap, 60) : 60,
      // (a compromise: lowered only under these)
      adaptiveResolution === "on" ? 0 : Number(adaptiveResolution),
      // (where the last game left it: not a minute of late frames at each launch)
      readResolutions()[this.resolutionKey(profile)] ?? null
    );
  }

  private applyRatio(ratio: number, before: string) {
    this.compileWatch.note(`résolution ×${ratio.toFixed(2)}`);
    this.compileWatch.qualityChanged(before, this.qualityNow());
    this.resize();
    writeResolution(this.resolutionKey(this.profile), this.resolution);
  }

  /**
   * The step up earned by the resolution, taken under the pause: on an iPad each
   * change flashes and hitches, never while driving
   */
  private raiseResolution() {
    if (this.settings.value.retroPixels || this.sweep || this.race) {
      return;
    }
    const before = this.qualityNow();
    const ratio = this.resolution.rise();
    if (ratio !== null) {
      this.applyRatio(ratio, before);
    }
  }

  /** The device's found resolution depends on these */
  private resolutionKey(profile: HubProfile): string {
    const { antialias, maxFps, adaptiveResolution, viewDistance } =
      this.settings.value;
    return [
      profile.id,
      antialias ? "aa" : "-",
      maxFps,
      adaptiveResolution,
      viewDistance,
      // (WebGL 2, bien plus lent : sa finesse pas reprise par WebGPU ensuite)
      ...(rendererUsed() === "webgl2" ? ["webgl2"] : []),
    ].join(".");
  }

  /**
   * The display's resolution options changed (sharpness, adaptive, frames per second):
   * the resolution starts again from the profile's
   */
  resolutionChanged() {
    if (this.profile) {
      this.resolution = this.adaptiveResolution(this.profile);
      // (retro pixels on or off: big squares, or smoothed back)
      if (this.renderer) {
        this.renderer.domElement.style.imageRendering = this.settings.value
          .retroPixels
          ? "pixelated"
          : "";
      }
      this.resize();
    }
  }

  private buildScene(container: HTMLElement) {
    const island = this.island;
    const profile = this.profile;
    const rings = profile.viewRings;
    const chunkPx = 64 * island.info.cell;
    const far = (rings + 0.6) * chunkPx;
    this.hole = rings * chunkPx - 64;

    // Two passes: the far scene (sky, sea, the coarse island) then, its depth
    // cleared, the near one (the chunks, the props, the kart). The same fog on both.
    const fog = () => new Fog(new Color(), FOG_CLEAR[0], FOG_CLEAR[1]);
    const scene = new Scene();
    scene.fog = fog();
    this.scene = scene;
    const farScene = new Scene();
    farScene.background = new Color();
    farScene.fog = fog();
    this.farScene = farScene;
    this.farCamera = new PerspectiveCamera(
      CAMERA_FOV,
      container.clientWidth / container.clientHeight,
      FAR_NEAR,
      FAR_VIEW
    );
    this.farCamera.up.set(0, 0, 1);
    if (this.farTerrain) {
      farScene.add(this.farTerrain.mesh);
    }

    const camera = new PerspectiveCamera(
      CAMERA_FOV,
      container.clientWidth / container.clientHeight,
      1,
      far * 1.05
    );
    camera.up.set(0, 0, 1);
    this.camera = camera;

    this.chunks = new Chunks(
      island,
      scene,
      rings,
      profile.fineRings,
      profile.buildBudget
    );
    this.chunks.installed = (mesh) => this.prepareForMirror(mesh);
    const weatherLevel = this.settings.value.weather;
    let particles = profile.particles;
    if (weatherLevel === "light") {
      particles *= LIGHT_WEATHER;
    } else if (weatherLevel === "off") {
      particles = 0;
    }
    this.particles = new HubParticles(particles);
    scene.add(this.particles.group);
    this.wisps = new HubWindWisps(wispCount(particles));
    scene.add(this.wisps.group);
    this.rainImpacts = new HubRainImpacts(
      weatherLevel === "off" ? 0 : profile.rainImpacts,
      (sx, sy, out) => this.impactSpot(sx, sy, out)
    );
    if (this.rainImpacts.mesh) {
      scene.add(this.rainImpacts.mesh);
    }
    this.wake = new WadeWake(scene, profile.particles, profile.wakePoints);
    this.lamps = new HubLamps(island, profile.localLights);
    this.lampionHalos = new HubLampionHalos(island, profile.propRange);
    if (this.lampionHalos.present) {
      scene.add(this.lampionHalos.points);
    }
    const crater =
      island.info.id === "island1" &&
      island.info.sites.some((s) => s.id === CRATER_SITE);
    this.crater = new HubCrater(crater);
    this.craterCull = crater ? new CraterCull(island.info.tunnels ?? []) : null;
    this.hallCull = new HallCull(island.info.id === "island1");
    this.crater.addHalo(scene, farScene);
    this.mineBats = new MineBats(island);
    this.airship = HubAirship.find(this.landmarks, island.info.propTypes);
    this.roadLooks = new RoadLooks(island.info);
    // (les animaux rares : dans la scène dès maintenant, cachés, compilés avec elle)
    const fox = HubRareFox.create(island);
    this.rares = [...(fox ? [fox] : []), ...createRareAnimals(island)].map(
      (animal) => ({
        animal,
        biome: island.info.biomes.findIndex((b) => b.id === animal.kind.biome),
      })
    );
    for (const { animal } of this.rares) {
      animal.events = {
        sound: (species, kind, ax, ay) => {
          const player = this.player;
          if (!this.silent && player) {
            const near = heardAt(
              Math.hypot(ax - player.x, ay - player.y),
              animal.kind.heard ?? RARE_HEARD
            );
            const sound = rareSound(species, kind);
            if (sound) {
              this.audio.playFile(sound.url, sound.volume * near);
            }
          }
        },
        coin: (coins) => {
          if (!this.silent) {
            const sound = rareSound(animal.kind.species, "coin");
            if (sound) {
              this.audio.playFile(sound.url, sound.volume);
            }
          }
          this.onRareCoin?.(coins);
        },
      };
      scene.add(animal.group);
    }
    scene.add(this.lamps.ray);
    this.mist = new HubMist(weatherLevel !== "off", profile.mistDetail);
    this.props = new HubProps(
      island,
      scene,
      profile.propRange,
      profile.lowRange,
      profile.lighterFar,
      profile.farScale,
      profile.detailScale
    );
    this.shadows = new HubShadows(
      island,
      this.props,
      profile.shadowRange,
      profile.shadowMapSize
    );
    // The landmarks beyond the props: in the near pass up to its camera's reach (a
    // little short: whole), in the far one from the props' range to the profile's
    if (profile.landmarkRange > profile.propRange) {
      this.farLandmarks = new HubLandmarks(
        island,
        this.landmarks,
        farScene,
        profile.propRange,
        profile.landmarkRange,
        profile.lighterFar
      );
    }
    if (this.horizonData && profile.horizonRange > profile.propRange) {
      this.horizon = new HubHorizon(
        this.horizonData,
        scene,
        farScene,
        profile.propRange,
        profile.horizonRange,
        profile.horizonKeep
      );
    }
    this.props.setLandmarks(
      this.landmarks,
      Math.min(profile.landmarkRange, far * LANDMARK_NEAR_REACH),
      this.farLandmarks
    );
    this.grass = new HubGrass(island, scene, {
      radius: profile.grassRadius,
      density: profile.grassDensity,
      clearings:
        island.info.id === "island1"
          ? [
              ...nookClearings(),
              ...golfGrassless(),
              ...WORM_GRASSLESS,
              ...tinyGrassless(),
              TREE_GRASSLESS,
              ...SANCTUARY_GRASSLESS,
              ...FAIR_GRASSLESS,
              ...RELAY_GRASSLESS,
              ...MUSEUM_GRASSLESS,
              ...WING_GRASSLESS,
              ...TREASURE_GRASSLESS,
              ...IXCALUNE_GRASSLESS,
              ...cargoGrassless(),
              ...BLACK_GRASSLESS,
              ...canopyGrassless(),
              ...ORRERY_GRASSLESS,
              ...METEORITE_GRASSLESS,
              ...AIRPORT_GRASSLESS,
              ...STADIUM_GRASSLESS,
              ...BALLOON_GRASSLESS,
              ...BAYOU_GRASSLESS,
              ...damGrassless(),
              ...beachGrassless(),
              ...frogsGrassless(),
              ...KERMESSE_GRASSLESS,
            ]
          : [],
    });
    this.trample = new TrampleTrail(profile.tramplePoints);
    this.crops = new HubCrops(island, scene, {
      radius: profile.cropRadius,
      density: profile.cropDensity,
    });
    this.tallCrops = new HubCrops(island, scene, {
      radius: profile.cropRadius,
      density: profile.cropDensity,
      tall: true,
    });
    this.markers = new HubMarkers(
      island,
      scene,
      farScene,
      this.i18n.t("island.teleporter")
    );

    // The water: toon-shaded, the sea's waves around the camera, a plane beyond
    this.water = new HubWater(
      island.info,
      this.islandAsset(island.info.shore ?? "shore.png"),
      scene,
      farScene,
      SEA_LEVEL,
      FAR_VIEW * 2.2,
      { half: profile.waveHalf, cell: profile.waveCell },
      island.info.id === "island1"
        ? this.plotWorks.flatMap(({ open, plan }, k) =>
            open ? [plotShore(island.info, PLOTS[k], landFor(plan))] : []
          )
        : []
    );
    this.chunks.waterMaterial = this.water.material;
    if (island.info.id === "island1") {
      this.isletsView = new IsletsView(
        scene,
        farScene,
        far * LANDMARK_NEAR_REACH,
        (secret) => this.isletSecrets.has(secret),
        (x, y) => island.groundHeight(x, y),
        this.wreckModel
      );
      this.wreckModel = null;
      this.aloft.show(scene, farScene, far * LANDMARK_NEAR_REACH, (x, y) =>
        island.groundHeight(x, y)
      );
      this.skyGarden.show(scene, farScene, {
        reach: far * LANDMARK_NEAR_REACH,
        light: this.profile.lighterFar,
        groundAt: (x, y) => island.groundHeight(x, y),
      });
      this.kartClimb.show(scene, farScene, far * LANDMARK_NEAR_REACH, (id) =>
        this.climbFinds.has(id)
      );
      this.nookView = new NookView(
        scene,
        farScene,
        far * LANDMARK_NEAR_REACH,
        NOOKS,
        (id) => this.nookFinds.has(id)
      );
      this.spectralView =
        this.island?.info.id === "island1"
          ? new SpectralView(
              scene,
              farScene,
              far * LANDMARK_NEAR_REACH,
              this.lantern,
              (id) => this.ghostFinds.has(id)
            )
          : null;
      this.obsidianView = new ObsidianView(
        scene,
        farScene,
        far * LANDMARK_NEAR_REACH,
        () => this.lavaFinds.has(LAVA_TREASURE.id)
      );
      this.canyonView = new CanyonView(
        scene,
        farScene,
        far * LANDMARK_NEAR_REACH,
        () => this.climbFinds.has("canyon-aiguille")
      );
      this.brumevaseView = new BrumevaseView(
        scene,
        farScene,
        far * LANDMARK_NEAR_REACH,
        () => this.climbFinds.has("brumevase-heron")
      );
      this.golfView = new GolfView(
        scene,
        farScene,
        far * LANDMARK_NEAR_REACH,
        this.golf
      );
      this.sandwormView = new SandwormView(
        scene,
        farScene,
        far * LANDMARK_NEAR_REACH,
        this.duneRun
      );
      this.ixcaluneView = new IxcaluneView(
        scene,
        farScene,
        far * LANDMARK_NEAR_REACH,
        () => this.climbFinds.has("ixcalune-disque")
      );
      this.eastCoast.build(scene, farScene, far * LANDMARK_NEAR_REACH, (id) =>
        this.climbFinds.has(id)
      );
      this.canopy.build(scene, farScene, far * LANDMARK_NEAR_REACH);
      this.orrery.build(scene, farScene, far * LANDMARK_NEAR_REACH);
      this.meteorite.build(scene, farScene, far * LANDMARK_NEAR_REACH);
      this.airport.build(scene, farScene, far * LANDMARK_NEAR_REACH);
      this.stadium.build(scene, farScene, far * LANDMARK_NEAR_REACH);
      this.balloons.build(scene, farScene, far * LANDMARK_NEAR_REACH);
      this.bayou.build(scene, farScene, far * LANDMARK_NEAR_REACH);
      this.dam.build(scene, farScene, far * LANDMARK_NEAR_REACH);
      this.beach.build(scene, farScene, far * LANDMARK_NEAR_REACH);
      this.frogs.build(scene, farScene, far * LANDMARK_NEAR_REACH);
      this.kermesse.build(scene, farScene, far * LANDMARK_NEAR_REACH);
      this.grottoView = new GrottoView(
        scene,
        farScene,
        far * LANDMARK_NEAR_REACH
      );
      this.tiny.show(scene, farScene, far * LANDMARK_NEAR_REACH);
      this.oldTree.show(scene, farScene, far * LANDMARK_NEAR_REACH);
      this.sanctuary.show(scene, farScene, far * LANDMARK_NEAR_REACH);
      this.fair.show(scene, farScene, far * LANDMARK_NEAR_REACH);
      this.riviera.show(
        scene,
        farScene,
        far * LANDMARK_NEAR_REACH,
        island.info.decks
      );
      this.gala.show(
        scene,
        farScene,
        far * LANDMARK_NEAR_REACH,
        island.info.id === "island1"
      );
      this.forges.show(
        scene,
        farScene,
        far * LANDMARK_NEAR_REACH,
        island.info.id === "island1"
      );
      this.toriis.show(scene, farScene, far * LANDMARK_NEAR_REACH);
      this.relay.show(scene, farScene, far * LANDMARK_NEAR_REACH);
      this.treasures.show(scene, farScene, far * LANDMARK_NEAR_REACH);
      if (this.ghostModels) {
        this.ghostShip = new GhostShipView(
          scene,
          farScene,
          far * LANDMARK_NEAR_REACH,
          this.ghostModels,
          CAPITAINE_ARENA
        );
        this.ghostModels = null;
      }
      this.aerieReach = far * LANDMARK_NEAR_REACH;
      const eagle = this.bossArenas.find((one) => one.id === "aigle");
      if (eagle) {
        this.raiseAerie(eagle, scene, farScene);
      }
    }

    // The sky of the hour: a dome following the camera, the sun, the moon, the stars
    this.sky = new HubSky(FAR_VIEW * 0.9);
    farScene.add(this.sky.group);

    // The renderer made beforehand (prepareNodeRenderer: its TSL materials installed)
    const renderer = this.nodeRenderer;
    if (!renderer) {
      throw new Error("Île : moteur de rendu absent");
    }
    renderer.outputColorSpace = LinearSRGBColorSpace;
    renderer.autoClear = false;
    renderer.setPixelRatio(this.pixelRatio());
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.domElement.style.imageRendering = this.settings.value.retroPixels
      ? "pixelated"
      : "";
    container.append(renderer.domElement);
    this.renderer = renderer;
    this.speedLines?.dispose();
    this.speedLines = new SpeedLines(container);
    this.speedFx.reset();

    // (a touch screen: the focus instead, no second image to draw: hub-focus.ts)
    if (profile.mirrorEvery > 0 && !this.controls.isTouchDevice) {
      this.mirror = new HubMirror(profile.mirrorEvery);
      // (its targets drawn like the screen: its pipelines the screen's own)
      if (this.nodeRenderer) {
        this.mirror.likeScreen(this.nodeRenderer);
      }
      this.carnet.mirror.set(true);
    }
  }

  // ---- The loop ----

  private readonly frame = (now: number) => {
    if (!this.running || !this.player) {
      return;
    }
    // (the display's frame rate at most, auto the profile's: the battery of the
    // phones and tablets)
    const maxFps = fpsCap(this.settings.value.maxFps, this.profile.maxFps);
    if (maxFps > 0 && now - this.lastFrame < frameInterval(maxFps)) {
      this.animation = requestAnimationFrame(this.frame);
      return;
    }
    // (deux images encore en cours de dessin : au prochain tour, le temps gardé)
    if (this.finished && !this.finished.next()) {
      this.animation = requestAnimationFrame(this.frame);
      return;
    }
    const delta = Math.min(now - this.lastFrame, MAX_FRAME_DELTA);
    const raw = now - this.lastFrame;
    this.lastFrame = now;
    const workStart = performance.now();
    this.compileWatch.frame(raw);
    const stages = this.compileWatch;
    stages.begin();
    // (a game pad: read once a frame; the kart's hits felt in it)
    const pad = this.controls.gamepad;
    if (pad.isConnected) {
      pad.poll(now);
      this.feel(this.player, now);
    }
    // (the debug's sweep: its resolution held; paused, the map or a menu over the
    // island: not judged)
    if (!this.settings.value.retroPixels && !this.sweep && !this.paused) {
      const before = this.qualityNow();
      const ratio = this.resolution.frame(raw);
      if (ratio !== null) {
        this.applyRatio(ratio, before);
      }
    }
    if (delta > 0) {
      this.fps = this.fps * 0.95 + (1000 / delta) * 0.05;
    }
    // (paused: the map open; the scene still drawn, the kart waiting)
    // (a race together: it goes on, the kart without its keys)
    this.accumulator =
      this.paused && !this.online ? 0 : this.accumulator + delta;
    stages.lap("autre");
    while (this.accumulator >= PHYSICS_STEP) {
      this.tick(now);
      this.accumulator -= PHYSICS_STEP;
    }
    stages.lap("physique");
    const alpha = this.accumulator / PHYSICS_STEP;
    if (this.finished) {
      this.finished.draw(() => this.render(alpha, delta, now));
    } else {
      this.render(alpha, delta, now);
    }
    stages.end();
    this.perf.work(performance.now() - workStart);
    this.animation = requestAnimationFrame(this.frame);
  };

  /** The kart hit or fallen in the water: the pad rumbles (once each) */
  private feel(player: Racer, now: number) {
    if (player.spinUntil > now && player.spinUntil !== this.feltSpin) {
      this.feltSpin = player.spinUntil;
      this.controls.gamepad.rumble("hit");
    }
    if (player.fallStart >= 0 && player.fallStart !== this.feltFall) {
      this.feltFall = player.fallStart;
      this.controls.gamepad.rumble("hit");
    }
    if (!this.paused) {
      this.racerService.feel(player, now);
    }
  }

  /** Les talents en balade (race/talents.ts) : l'allure de Luna, l'ombre d'un ami */
  private talentTick(player: Racer) {
    // (jamais pendant un défi : personne ne le rend plus dur)
    const shade =
      this.challengeMarks === null && (this.remotes?.shades(player) ?? false);
    const stars = followsStars(player) && this.starlitAt(player);
    easeAura(player, talentPace(player, shade, stars));
  }

  private readonly starPlaces: StarlitPlaces = {
    night: 0,
    deep: false,
    terrain: null,
    ship: null,
    station: null,
    halls: [],
  };

  /** Le talent de Luna Star : la nuit, ou un lieu sans soleil (progression/starlit.ts) */
  private readonly starlitAt = (racer: Racer): boolean => {
    const places = this.starPlaces;
    places.night = this.skyState.night;
    places.deep = this.deep?.active ?? false;
    places.terrain = this.terrain;
    places.ship = this.mothership;
    places.station = this.station;
    places.halls = this.island?.info.halls ?? [];
    return starlit(racer, places);
  };

  /** Repêché : l'élan de Tooney (race/talents.ts) */
  private splashOut(player: Racer) {
    const spring = splashBoost(player);
    if (spring) {
      this.racerService.setBonus(player, spring.boost, spring.time);
    }
  }

  /** The last tick's time (the race's clock) */
  private tickedAt = 0;

  private tick(now: number) {
    const player = this.player;
    this.ticks++;
    this.tickedAt = now;
    this.shrinkTick(player);
    this.diveTick(player);
    this.water?.tick(1 / 60);
    this.playShot(this.airport.tick(PHYSICS_STEP / 1000, player));
    this.playShot(this.balloons.tick(PHYSICS_STEP / 1000));
    if (this.stadium.splash(PHYSICS_STEP / 1000, player)) {
      this.playGame("stade-boue", 1, 0.92 + Math.random() * 0.16);
    }
    this.bayou.tick(PHYSICS_STEP / 1000);
    if (this.terrain?.islets) {
      this.terrain.islets.time += PHYSICS_STEP;
    }
    if (this.race) {
      this.aloft.leave();
      this.skyGarden.leave();
      this.tiny.leave();
      this.oldTree.leave();
      this.sanctuary.leave();
      // (les roues d'obsidienne : sans effet en course, en arène, contre un boss)
      this.obsidian.leave(this.terrain);
      this.lantern.leave();
      // (in a race, an arena, a boss's: only if its course lends it, to all)
      this.floodArena(this.race);
      this.lendClaws(this.race);
      this.studs.race(this.race, this.abilities.set.lent, this.icy);
      player.floats = this.abilities.set.lent.has("amphibie");
      if (this.waveView) {
        for (const racer of this.race.racers) {
          racer.floats = player.floats;
        }
      }
      this.racerService.ride = player.floats ? this.rideSea : null;
      this.floatGrid(this.race, now);
      this.tinyRaceTick(this.race);
      this.raceTick(this.race, now);
      return;
    }
    this.talentTick(player);
    if (this.deep?.active) {
      this.aloft.leave();
      this.skyGarden.leave();
      this.tiny.leave();
      this.oldTree.leave();
      this.sanctuary.leave();
      this.leaveCoaster();
      this.leaveTour();
      this.deepTick(now);
      return;
    }
    player.prevX = player.x;
    player.prevY = player.y;
    player.prevRotation = player.rotation;

    // Drowned: carried by the magnet onto the nearest shore
    const carry = this.shoreCarry;
    if (carry) {
      this.carryAshore(player, carry, now);
      return;
    }
    // Fallen in (the lava, a gulf): fished out after a while, on the last dry place
    if (player.fallStart >= 0) {
      const t = now - player.fallStart;
      if (!player.respawned && t > RESPAWN_DELAY - FALL_DROP_TIME) {
        player.x = player.prevX = this.safe.x;
        player.y = player.prevY = this.safe.y;
        player.rotation = player.prevRotation = this.safe.rotation;
        player.heading = this.safe.rotation;
        player.accelerationLevel = 0;
        player.speed = 0;
        // (in a tunnel: on its floor again; where two cross: the one it was in)
        this.terrain?.place(this.safe.x, this.safe.y, this.safe.tunnel);
        if (this.safe.h !== undefined) {
          this.terrain?.attend(this.safe.h);
        }
        this.racerService.resetHeight(player);
        player.sunk = 0;
        player.respawned = true;
      }
      if (t > RESPAWN_DELAY) {
        player.fallStart = -1;
        player.respawned = false;
        this.splashOut(player);
      }
      return;
    }

    // (on a guided bounce's arc, la Forêt des Champignons : moved by it, not driven;
    // put down at its end, hub-features.ts)
    if (this.features?.flying(player)) {
      this.features.tick(now, player);
      return;
    }
    // (aspiré par les remous d'un passage vers le grand fond)
    if (this.deepTick(now)) {
      return;
    }
    // (il nage dans la nef du sanctuaire)
    if (this.sanctuarySwim(player, now)) {
      return;
    }
    // (sur les montagnes russes de la kermesse : porté par la voie)
    if (this.coasterTick(player, now)) {
      return;
    }
    // (dans la soute du Grand Tour de l'île, ou sur sa rampe)
    if (this.tourTick(player, now)) {
      return;
    }
    // (hit by a trap: spinning, no control)
    // (the prelude's belvedere shot: the kart waits on the ledge)
    const actions =
      player.spinUntil > now || this.handsOff
        ? SPIN_ACTIONS
        : this.panoramaShot || this.heldRev !== null
          ? NO_ACTIONS
          : this.controls.getAction();
    this.roamActions = actions;
    // (Toit Néon's climbing lanes near: their corridors' ground, hub-climb.ts)
    const walls = this.features?.antiGravity() ?? null;
    const terrain = this.terrain;
    terrain.overlay = walls?.overlay ?? null;
    player.floats = this.mayFloat();
    this.racerService.ride = player.floats ? this.rideSea : null;
    this.studsTick(player);
    this.obsidianTick(player, terrain);
    this.lanternTick(player, terrain);
    this.lightTick(player, actions);
    this.hotAirTick(player, actions);
    this.applyActions(player, actions);
    if (this.heldRev !== null) {
      player.speed = player.accelerationLevel = 0;
      player.rev = this.heldRev;
    }
    this.seaDrift(player);
    // (at an anti-gravity wall's top: slid back down, along the edge, not perched)
    walls?.settle(player, (x, y) => !this.racerService.blocked(player, x, y));
    // (into a tunnel by a portal, out of it by either; onto a platform, off it)
    const platform = terrain.platform;
    terrain.follow(player.x, player.y, player.h, player.airborne);
    this.updateHeight(player, now);
    this.onPlatform(player, platform);
    this.stationVoid(player, now);
    // (an online party: the other karts push it away softly)
    this.remotes?.push(player, player.h, (dx, dy) => {
      if (!this.racerService.blocked(player, player.x + dx, player.y + dy)) {
        player.x += dx;
        player.y += dy;
      }
    });
    this.trafficContact(player, now);
    this.isletFinds(player, now);
    this.climbTreasure(player);
    this.frostTreasure(player);
    this.golfTick(player);
    this.eastTick(player);
    this.sandwormTick(player);
    this.canopyTick(player);
    this.orreryTick(player);
    this.damTick(player);
    this.beachTick(player);
    this.frogsTick(player);
    this.nookTick(player);
    this.tinyTick(player);
    this.nudge(player, this.oldTree.tick(player));
    this.nudge(player, this.sanctuary.tick(player));
    this.fairTick(player);
    this.forgeTick(player);
    this.toriis.tick(player);
    this.relayTick(player);
    this.treasures.tick(player, !this.race && this.challengeMarks === null);
    this.aloftTick(player, now);
    this.skyGarden.tick(player, this.challengeMarks === null);
    // Across a climbing lane's seam: moved on the map, drawn where it was
    // (into a lane only going its way: not driving past its foot)
    let jump = walls?.seam(
      player.x,
      player.y,
      Math.sin(player.angle) * player.speed,
      Math.cos(player.angle) * player.speed,
      player.h
    );
    if (jump?.h !== undefined && jump.h < player.h && player.speed <= 0) {
      // (down the gorge's wall from its top: driving, not thrown back onto its end
      // by a bump just out of it)
      jump = null;
    }
    if (walls && jump) {
      const h = player.h;
      player.x += jump.dx;
      player.prevX += jump.dx;
      player.y += jump.dy;
      player.prevY += jump.dy;
      if (jump.h !== undefined) {
        // (the gorge's wall's top: onto the plateau, or into its sheet under it)
        terrain.attend(jump.h);
      }
      this.racerService.resetHeight(player);
      const dz = player.h - h;
      this.cameraGround += dz;
      walls.rebase(jump.dx, jump.dy, dz);
      this.doors?.placed(player.x, player.y);
    }
    this.defineDriverPic(actions, now);

    // (sinking into the water, slower the faster it goes: drowned once it closes
    // over the kart, fished out onto the nearest shore)
    const drowned = this.racerService.sink(player);
    this.wading(player);
    // (drowned, in the lava, or at the bottom of a circuit's gulf, nothing to drive
    // back up: Valhalla's crater's scree, its wall's foot)
    const lava =
      (terrain.isWater(player.x, player.y) &&
        terrain.waterDepth(player.x, player.y) === 0) ||
      this.underLava(player.x, player.y, this.lavaNow(now));
    if (
      !player.airborne &&
      (drowned || lava || this.inPit(player.x, player.y))
    ) {
      const shore = drowned ? this.shoreNear(player.x, player.y) : null;
      if (shore) {
        this.startShoreCarry(player, shore, now);
        return;
      }
      if (lava) {
        this.lavaHint(player);
      }
      this.letGo(player);
      player.fallStart = now;
      player.respawned = false;
      player.falls++;
      this.racerService.cancelDrift(player);
      return;
    }
    // Onto a teleport pad (on the ground): its race
    if (!player.airborne) {
      const pad = this.padAt(player.x, player.y);
      if (pad !== this.onPad) {
        this.onPad = pad;
        this.padEntered.set(pad);
      }
      // Into an open boss's arena (its middle): its fight
      this.bossTrigger(player);
      // Out of the prelude's tunnel on the big island: its flyover
      const prelude = this.prelude;
      if (
        prelude?.watchExit &&
        !this.panoramaShot &&
        !this.race &&
        Math.hypot(player.x - prelude.exit.x, player.y - prelude.exit.y) <
          prelude.exitReach
      ) {
        prelude.exitReached();
      }
      if (prelude?.watchLeave && !insidePrelude(player.x, player.y)) {
        prelude.left();
      }
      // Through a door (Toit Néon's tower): where it leads, at once
      const door = this.doors?.entered(player.x, player.y);
      if (door) {
        void this.moveWithin(door.toX, door.toY).then((spot) => {
          if (spot && this.player === player) {
            player.rotation = player.prevRotation = door.rotation;
            this.playGame("lieu-ascenseur");
          }
        });
        return;
      }
    }
    // The circuits' traps and belts near the kart (a trapdoor: it falls)
    this.features?.tick(now, player);
    if (player.fallStart >= 0) {
      return;
    }
    // A boost pad driven onto: at once its top speed, boosted (x1.5), then the
    // boost's own end
    if (this.boostPads?.tick(player)) {
      this.padBoost(player);
    }
    // A conveyor belt's lane under it: carried faster, or held back
    this.lanes?.tick([player], this.lanesClock(now));
    const noted =
      this.ticks % SAFE_TICKS === 0 &&
      !player.airborne &&
      this.wade === 0 &&
      // (ni sur la lave, ni sur l'îlot du Titan : on n'en sortirait plus)
      !this.obsidian.wheels.on &&
      // (ni sur une passerelle fantôme : elle ne sera pas toujours là)
      this.lantern.on < 0 &&
      !terrain.onLava(player.prevX, player.prevY) &&
      !lavaBound(player.x, player.y) &&
      terrain.ground(player.x, player.y) > 0.5;
    // (on a bridge, in a tunnel between two bridges or at its mouths: on a passage
    // through a rock in the water, Valhalla's, its axis abreast of the kart, at its
    // height: put back on its own level, in the tunnel or on the deck it fell from,
    // not on the bank before the passage)
    const aside =
      noted &&
      ((this.island.attrAt(player.prevX, player.prevY) & ATTR_BRIDGE) !== 0 ||
        terrain.openNear(player.prevX, player.prevY, SAFE_PORTAL));
    const axis = aside
      ? terrain.passageAxis(
          player.prevX,
          player.prevY,
          PASSAGE_REACH,
          PASSAGE_HALF
        )
      : null;
    if (axis && this.safeGround(axis.x, axis.y)) {
      const way = (Math.atan2(axis.ux, axis.uy) * 180) / Math.PI;
      const turn = ((((player.rotation - way) % 360) + 540) % 360) - 180;
      this.safe = {
        x: axis.x,
        y: axis.y,
        rotation: (way + (Math.abs(turn) > 90 ? 180 : 0) + 360) % 360,
        tunnel: terrain.tunnel,
        h: player.h,
      };
    } else if (
      noted &&
      // (not on a bridge: fallen off it, back on the ground before it; nor in a
      // tunnel between two bridges, nor at its mouths: on the bank before them)
      !aside &&
      this.safeGround(player.prevX, player.prevY)
    ) {
      // (a little behind: not on the very edge of the water)
      this.safe = {
        x: player.prevX,
        y: player.prevY,
        rotation: player.rotation,
        tunnel: terrain.tunnel,
        h: player.h,
      };
    }
  }

  /** Under a great hall's roof (island.json `halls`: the robot factory's) */
  /** In the Vaisseau alien's ship, in the air (the kart at its height) */
  private inShip(x: number, y: number): boolean {
    const player = this.player;
    return !!player && (this.mothership?.inside(x, y, player.h) ?? false);
  }

  /**
   * Le voile blanc d'un téléporteur : il monte dans sa lumière, s'efface en
   * VEIL_FADE ms une fois le kart posé (hub-page.component : son opacité)
   */
  private updateVeil() {
    const now = performance.now();
    const player = this.player;
    const blue = this.rising ? 1 : (this.deep?.veil ?? 0);
    const light = Math.max(
      blue,
      player ? (this.features?.veil(player) ?? 0) : 0
    );
    if (light > 0) {
      this.deepVeil.set(blue > 0);
      this.veilFadeFrom = now;
    }
    const veil =
      light > 0
        ? light
        : Math.max(0, 1 - (now - this.veilFadeFrom) / VEIL_FADE);
    if (
      Math.abs(veil - this.veilShown) > 0.02 ||
      (veil === 0) !== (this.veilShown === 0)
    ) {
      this.veilShown = veil;
      this.veil.set(Math.round(veil * 100) / 100);
    }
  }

  /** Dans le volume caché de la Station orbitale (le kart à sa hauteur) */
  private inStation(x: number, y: number): boolean {
    const player = this.player;
    return !!player && (this.station?.inside(x, y, player.h) ?? false);
  }

  /**
   * La Station orbitale, chaque pas du kart libre : son dernier point sûr gardé (sur
   * son sol), la chute dans le vide qui y ramène (la chute et le repêchage de
   * toujours). Vrai quand il tombe
   */
  private stationVoid(player: Racer, now: number): boolean {
    const station = this.station;
    if (!station || !station.inside(player.x, player.y, player.h + 600)) {
      return false;
    }
    const z = station.info.z;
    if (!player.airborne && player.h >= z - STATION_FLOOR) {
      if (this.ticks % STATION_SAFE_EVERY === 0) {
        this.stationSafe = {
          x: player.x,
          y: player.y,
          rotation: player.rotation,
          h: player.h,
        };
      }
      return false;
    }
    if (player.h > z - STATION_VOID || player.fallStart >= 0) {
      return false;
    }
    const [ax, ay, az] = station.info.arrival;
    const safe = this.stationSafe ?? { x: ax, y: ay, rotation: 90, h: az };
    this.safe = { ...safe, tunnel: undefined };
    player.fallStart = now;
    player.respawned = false;
    player.falls++;
    player.accelerationLevel = 0;
    player.speed = 0;
    this.racerService.cancelDrift(player);
    return true;
  }

  private underRoof(x: number, y: number): boolean {
    for (const [x0, y0, x1, y1] of this.island?.info.halls ?? []) {
      if (x >= x0 && x <= x1 && y >= y0 && y <= y1) {
        return true;
      }
    }
    return inMuseum(x, y, this.player?.h ?? 0);
  }

  /**
   * At the bottom of a circuit's gulf (features.json's `pit`); not in a tunnel's
   * tube (its floor is the kart's ground, whatever lies over or under it)
   */
  private inPit(x: number, y: number): boolean {
    return (
      (this.features?.pitAt(x, y) ?? false) &&
      !(this.terrain?.sheltered(x, y) ?? false) &&
      !(this.terrain?.perchedAt(x, y) ?? false)
    );
  }

  /**
   * Drowned on the island: the magnet comes down, takes the kart out of the water
   * and carries it over to `shore` (world/magnets.ts, as in the races)
   */
  private startShoreCarry(player: Racer, shore: HubReturn, now: number) {
    const island = this.island;
    const from = { x: player.x, y: player.y, z: player.h };
    const to = { x: shore.x, y: shore.y, z: shore.h ?? player.h };
    let top = Math.max(from.z, to.z);
    for (let i = 0; i <= 12; i++) {
      const t = i / 12;
      top = Math.max(
        top,
        island?.heightAt(
          from.x + (to.x - from.x) * t,
          from.y + (to.y - from.y) * t
        ) ?? top
      );
    }
    this.letGo(player);
    this.playGame("kart-plouf");
    this.playGame("kart-aimant", 1, 1, 0.5);
    this.shoreCarry = {
      from,
      to,
      top,
      start: now,
      rotationFrom: player.rotation,
      rotationTo: shore.rotation,
    };
    this.safe = shore;
    player.falls++;
    player.sunk = 0;
    player.speed = 0;
    player.accelerationLevel = 0;
    this.racerService.cancelDrift(player);
    this.feltFall = -2;
    this.controls.gamepad.rumble("hit");
    if (this.scene && player.design?.obj) {
      this.shoreMagnets ??= new Magnets(this.scene);
      this.shoreMagnets.start(player.design.obj, now);
    }
  }

  /** One tick in the magnet's hold, put down on the shore at its end */
  private carryAshore(
    player: Racer,
    carry: NonNullable<HubService["shoreCarry"]>,
    now: number
  ) {
    const t = now - carry.start;
    player.speed = 0;
    player.accelerationLevel = 0;
    player.vz = 0;
    if (t >= CARRY_RELEASE) {
      this.shoreCarry = null;
      player.x = player.prevX = carry.to.x;
      player.y = player.prevY = carry.to.y;
      player.rotation = player.prevRotation = carry.rotationTo;
      player.heading = carry.rotationTo;
      this.terrain?.place(carry.to.x, carry.to.y, undefined);
      this.racerService.resetHeight(player);
      this.splashOut(player);
      return;
    }
    const pose = carryPose(carry, t);
    player.prevH = Number.isNaN(player.h) ? pose.z : player.h;
    player.x = pose.x;
    player.y = pose.y;
    player.h = pose.z;
    player.airborne = true;
    const turn =
      ((((carry.rotationTo - carry.rotationFrom) % 360) + 540) % 360) - 180;
    player.rotation = (carry.rotationFrom + turn * pose.progress + 360) % 360;
    player.heading = player.rotation;
  }

  /**
   * The shore nearest a kart drowned at (x, y): the nearest dry ground (not the
   * water, a wall, a prop, a gulf's brink) a little inland, the kart facing away from
   * the water; the closest in height to the water among the nearest (not up a cliff
   * over it when a beach is as near), far out at sea too (island.ts nearestShore).
   * Null: none.
   */
  private shoreNear(x: number, y: number): HubReturn | null {
    const island = this.island;
    if (!island) {
      return null;
    }
    return nearestShore(
      x,
      y,
      (px, py) =>
        island.inside(px, py) &&
        !island.isWet(px, py) &&
        island.ground(px, py) > WALL &&
        !(this.terrain?.perchedAt(px, py) ?? false) &&
        this.safeGround(px, py),
      (px, py) => island.heightAt(px, py)
    );
  }

  /**
   * A place to come back to after a fall: not within SAFE_CLEAR px of a gulf (the
   * brink the kart has just left: put back there, it would slide in again)
   */
  private safeGround(x: number, y: number): boolean {
    for (let k = 0; k < 8; k++) {
      const a = (k * Math.PI) / 4;
      if (
        this.inPit(x + Math.cos(a) * SAFE_CLEAR, y + Math.sin(a) * SAFE_CLEAR)
      ) {
        return false;
      }
    }
    // (nor on the ground the rising lava floods: covered when put back there)
    return (
      !this.inPit(x, y) &&
      !(this.lavaRise?.floods(x, y, this.terrain?.heightAt(x, y) ?? 0) ?? false)
    );
  }

  /**
   * The rising lava now (hub-lava-rise.ts): in a race, at the race's time (the same
   * for all its players); on the island, at the hub's clock's (an online party's
   * guests follow their host's); null: an island without
   */
  private lavaNow(now: number): LavaState | null {
    const rise = this.lavaRise;
    if (!rise) {
      return null;
    }
    const race = this.race;
    const t = race
      ? now - race.startTime
      : this.clock.total() * (DAY_LENGTH / 24);
    return rise.at(t, this.lavaForced);
  }

  /** Under the rising lava `lava` at (x, y): a kart there falls in */
  private underLava(x: number, y: number, lava: LavaState | null): boolean {
    return (
      !!lava &&
      !!this.lavaRise &&
      this.lavaRise.covers(x, y, this.terrain?.heightAt(x, y) ?? 0, lava)
    );
  }

  /**
   * The race's line stretch the rising lava covers now (the mini-map's, drawn red):
   * [from, to], the line's indexes; null: none covered
   */
  raceFlooded(): [number, number] | null {
    const dry = this.race?.course.dryLine;
    const lava = dry ? this.lavaNow(performance.now()) : null;
    return dry && lava?.covered ? [dry.from, dry.to] : null;
  }

  /** The rising lava's phase forced (hubDebug.lava; null: its cycle's again) */
  /** A thing of Lava Works' bowl (its BowlLevel) out of the camera's sight */
  private bowlHides(level: BowlLevel): boolean {
    return level > 0 && !!this.craterCull?.hides(level);
  }

  /**
   * The kart put before a talking character (its view point: up the street from it),
   * turned toward it (hubDebug.npc("brumaire")); its ids when unknown
   */
  async debugNpc(id: string): Promise<string> {
    const npcs = [
      ...(this.island?.info.npcs ?? []),
      ...themeNpcs(),
      ...villageNpcs(),
      ...isletNpcs(),
      ...climbNpcs(),
      ...forgeNpcs(),
    ];
    const npc = npcs.find((one) => one.id === id);
    if (!npc || !this.player) {
      return `PNJ inconnu : ${npcs.map((one) => one.id).join(", ")}`;
    }
    this.setPaused(false);
    const [vx, vy] = npc.view;
    // (au-dessus de l'île : posé à son étage)
    const spot =
      npc.h === undefined
        ? await this.teleport(vx, vy)
        : (await this.placeApart(vx, vy, npc.h, 0))
          ? { x: vx, y: vy }
          : null;
    const player = this.player;
    if (!spot || !player) {
      return `${npc.name} : téléportation refusée`;
    }
    player.rotation = player.prevRotation = hubDebugRotation({
      ...spot,
      lookX: npc.x,
      lookY: npc.y,
    } as HubDebugView);
    return `${npc.name} (${npc.x}, ${npc.y})`;
  }

  /** The kart on the road in front of a hint stele, facing it (hubDebug.stele) */
  async debugStele(index: number): Promise<string> {
    const stele = this.steles.steles()[index];
    if (!stele) {
      return "pas de stèle d'indice sur cette île";
    }
    const front = steleFront(stele, STELE_DEBUG_AWAY);
    const spot = await this.teleport(front.x, front.y);
    const player = this.player;
    if (!spot || !player) {
      return "stèle d'indice : téléportation refusée";
    }
    player.rotation = player.prevRotation = hubDebugRotation({
      x: spot.x,
      y: spot.y,
      lookX: stele.x,
      lookY: stele.y,
    } as HubDebugView);
    return `stèle d'indice ${stele.id} (${stele.x}, ${stele.y})`;
  }

  /** The player on the highest ground under the height h (a deck in the air) */
  private liftTo(h: number) {
    const player = this.player;
    if (!player || !this.terrain) {
      return;
    }
    this.terrain.attend(h);
    this.racerService.resetHeight(player);
    this.cameraGround = player.h;
  }

  /**
   * Le kart posé sur un sol en l'air au-dessus de la mer (la Station orbitale : sa
   * plate-forme, son tablier), là où `teleport` le refuse ; null en course
   */
  private async placeApart(
    x: number,
    y: number,
    h: number,
    rotation: number
  ): Promise<{ x: number; y: number } | null> {
    const island = this.island;
    const player = this.player;
    if (!island || !player || this.race || !island.inside(x, y)) {
      return null;
    }
    if (!this.driveMove) {
      this.onTravel?.();
    }
    await island.ensureAround(x, y, 1200);
    if (!this.running || this.player !== player) {
      return null;
    }
    this.leaveDeep();
    player.x = player.prevX = x;
    player.y = player.prevY = y;
    player.rotation = player.prevRotation = player.heading = rotation;
    player.angle = MathUtils.degToRad(rotation);
    player.speed = 0;
    player.accelerationLevel = 0;
    player.fallStart = -1;
    this.letGo(player);
    this.shoreCarry = null;
    if (this.terrain) {
      this.terrain.inside = -1;
      this.terrain.place(x, y, undefined);
    }
    this.liftTo(h);
    this.safe = { x, y, rotation, h };
    this.stationSafe = this.station?.inside(x, y, h)
      ? { x, y, rotation, h }
      : this.stationSafe;
    for (let k = 0; k < 40 && !this.chunks.ready(x, y); k++) {
      this.chunks.update(x, y, LOAD_BUILD_BUDGET);
    }
    this.streets?.update(x, y, LOAD_BUILD_BUDGET);
    this.props.update(x, y, true);
    this.weather?.snap();
    this.hudAt = 0;
    this.resolution.settle();
    return { x, y };
  }

  /**
   * La Station orbitale (`hubDebug.station()`) : posé sur la plate-forme (« depart »),
   * devant le téléporteur de retour, avant la spirale, avant le looping, avant la
   * route tordue ; « vaisseau » : devant le socle du téléporteur, dans le hangar
   */
  async debugStation(where: string): Promise<string> {
    const st = this.island?.info.station;
    const ship = this.island?.info.mothership;
    if (!st) {
      return "pas de Station orbitale sur cette île";
    }
    const site = this.island?.info.sites.find(
      (s) => s.id === "orbital-station"
    );
    const [ax, ay, az] = st.arrival;
    const [tx, ty] = st.teleporter;
    const [ix, iy, bx, by] = st.tube;
    const [lx, ly, ox, oy] = st.loop;
    const spots: Record<string, [number, number, number, number]> = {
      depart: [(site?.x ?? ax) - 60, site?.y ?? ay, az, 90],
      arrivee: [ax, ay, az, 90],
      teleporteur: [tx + 70, ty, az, 270],
      tube: [(ix + bx) / 2 - 40, (iy + by) / 2, az, 90],
      spirale: [bx - 60, by, az, 90],
      looping: [lx + 90, ly, az + 120, 270],
      tordue: [ox + 10, oy, az + 120, 270],
    };
    if (ship) {
      const [sx, sy, sz] = ship.teleporter;
      spots["vaisseau"] = [sx + 90, sy, sz, 270];
    }
    const spot = spots[where];
    if (!spot) {
      return `endroits : ${Object.keys(spots).join(", ")}`;
    }
    const [x, y, h, rotation] = spot;
    const placed = await this.placeApart(x, y, h, rotation);
    if (!placed) {
      return "station : téléportation refusée";
    }
    return `station : ${where} (${Math.round(x)}, ${Math.round(y)}, ${Math.round(this.player?.h ?? 0)})`;
  }

  async debugShip(where: string): Promise<string> {
    const ship = this.island?.info.mothership;
    if (!ship) {
      return "pas de vaisseau mère sur cette île";
    }
    const site = this.island?.info.sites.find((s) => s.id === "alien-ship");
    const [bx, by] = ship.beam;
    const spots: Record<string, [number, number, number | null, number]> = {
      rayon: [bx, by + 140, null, 180],
      hangar: [ship.iris[0] + 60, ship.iris[1] - 90, ship.z, 180],
      depart: [(site?.x ?? bx) - 60, site?.y ?? by, ship.z, 90],
    };
    const spot = spots[where];
    if (!spot) {
      return `endroits : ${Object.keys(spots).join(", ")}`;
    }
    const [x, y, h, rotation] = spot;
    const placed = await this.teleport(x, y, rotation, true);
    if (!placed) {
      return "vaisseau : téléportation refusée";
    }
    if (h !== null) {
      // (the teleport's spot: on the ground; the ship's floor right over it)
      const player = this.player;
      if (player) {
        player.x = player.prevX = x;
        player.y = player.prevY = y;
      }
      this.liftTo(h);
    }
    return `vaisseau : ${where} (${Math.round(x)}, ${Math.round(y)}, ${Math.round(this.player?.h ?? 0)})`;
  }

  debugLava(phase: LavaPhase | null): string {
    this.lavaForced =
      phase === "low" || phase === "warn" || phase === "high" ? phase : null;
    if (!this.lavaRise) {
      return "pas de lave qui monte sur cette île";
    }
    return this.lavaForced === null
      ? "lave qui monte : son cycle"
      : `lave qui monte forcée : ${this.lavaForced}`;
  }

  /** The player's keys on the kart (as in the races) */
  private applyActions(racer: Racer, actions: Actions) {
    const rs = this.racerService;
    // (where two tunnels cross, one over the other: this kart's floor)
    this.terrain?.attend(racer.h);
    if (racer === this.player && this.climbs(racer, actions)) {
      return;
    }
    const flying = racer === this.player && this.kartSky.flying;
    if (racer === this.player) {
      this.figures(racer);
    }
    if (actions[MoveAction.go_backward]) {
      // (en vol, le frein fait descendre : il s'arrête, sans reculer)
      rs.move(
        racer,
        flying && racer.accelerationLevel <= 0
          ? MoveAction.no_move
          : MoveAction.go_backward
      );
    }
    if (actions[MoveAction.go_forward]) {
      rs.move(racer, MoveAction.go_forward);
    }
    racer.braking = !!actions[MoveAction.brake_turn];
    if (racer.braking) {
      rs.move(racer, MoveAction.brake_turn);
    }
    if (actions[MoveAction.no_move]) {
      rs.move(racer, MoveAction.no_move);
      rs.cancelDrift(racer);
    }
    rs.steer(racer, actions);
    const jumpPressed = !!actions[MoveAction.jump] && !racer.jumpHeld;
    racer.jumpHeld = !!actions[MoveAction.jump];
    if (actions[MoveAction.jump]) {
      if (jumpPressed && racer.airborne) {
        if (!flying && racer.airTicks * PHYSICS_STEP < TRICK_WINDOW) {
          this.startTrick(racer);
        }
      } else if (jumpPressed) {
        rs.jump(racer);
      }
    } else {
      rs.driftTurbo(racer);
    }
  }

  /** Le super saut et le vol (progression/kart-sky.ts) */
  readonly kartSky = new KartSky();
  /** La charge du super saut, l'aide du vol (null : rien à montrer) */
  readonly skyHud = signal<SkyHud | null>(null);
  private debugSuperJump = false;
  private debugFlight = false;
  private readonly ring = new StickRing();
  private readonly ringAt = { x: 0, y: 0 };
  private figureKey = false;

  /** `hubDebug.supersaut()`, `hubDebug.vol()` : à l'essai ; `false` : selon la partie */
  private readonly installSky = [
    addHubDebug("supersaut", (on = true) => {
      this.debugSuperJump = on !== false;
      return this.debugSuperJump
        ? "super saut : à l'essai (saut gardé une seconde, puis lâché ; gauche et droite visent)"
        : "super saut : selon la partie";
    }),
    addHubDebug("vol", (on = true) => {
      this.debugFlight = on !== false;
      return this.debugFlight
        ? "vol : à l'essai (deux appuis sur saut ; saut : monter, frein : descendre)"
        : "vol : selon la partie";
    }),
  ];

  /** Un pouvoir du ciel ici : prêté par la course, demandé par le défi, ou en balade */
  private maySky(id: "super-saut" | "vol", tried: boolean): boolean {
    if (this.abilities.set.lent.has(id)) {
      return true;
    }
    if (
      this.race ||
      this.aloft.race.running ||
      !this.skyGarden.allows(id) ||
      // (au cratère, deux appuis sur saut : son second saut)
      (id === "vol" &&
        (this.meteorite.gravity.on ||
          this.balloons.air.flying ||
          this.meteorite.geyser.phase === "rising")) ||
      !(tried || this.abilities.has(id))
    ) {
      return false;
    }
    return (
      this.challengeMarks === null ||
      challengePowers(this.challengeMarks.challenge).includes(id)
    );
  }

  /** Sous un toit : un tunnel, une halle, la grotte, le vaisseau, la station */
  private shutIn(racer: Racer, floor: number): boolean {
    const { x, y, h } = racer;
    if (
      this.mothership?.inside(x, y, h) ||
      this.station?.inside(x, y, h) ||
      underVault(x, y, h) ||
      inMuseum(x, y, h) ||
      this.terrain?.tunnel !== undefined ||
      this.terrain?.sheltered(x, y)
    ) {
      return true;
    }
    if (!this.overHall(x, y)) {
      return false;
    }
    // (déjà en vol : une arête de la montagne passée de près ne le fait pas tomber)
    return this.kartSky.flying
      ? h - floor < HALL_DOOR
      : h < roofUnder(x, y, floor) - HALL_DOOR / 2;
  }

  private overHall(x: number, y: number): boolean {
    for (const [x0, y0, x1, y1] of this.island?.info.halls ?? []) {
      if (x >= x0 && x <= x1 && y >= y0 && y <= y1) {
        return true;
      }
    }
    return false;
  }

  /** Le super saut, le vol, avant la hauteur du kart ; vrai : il vole */
  private soar(player: Racer): boolean {
    const mayJump = this.maySky("super-saut", this.debugSuperJump);
    const mayFly = this.maySky("vol", this.debugFlight);
    if (!mayJump && !mayFly && !this.kartSky.flying) {
      return false;
    }
    const actions = this.race ? this.raceInput : this.roamActions;
    const ground = this.terrain?.heightAt(player.x, player.y) ?? 0;
    const free =
      player.fallStart < 0 &&
      player.spinUntil <= this.tickedAt &&
      (player.size ?? 1) === 1 &&
      !this.kartClimb.on &&
      !this.shutIn(player, ground);
    const { jump, flight } = this.kartSky.tick(player, {
      held: !!actions?.[MoveAction.jump],
      sink:
        !!actions?.[MoveAction.go_backward] ||
        !!actions?.[MoveAction.brake_turn],
      steer:
        player.status === RacerStatus.drifting
          ? 1
          : Math.abs(
              actions?.steer ??
                (actions?.[MoveAction.turn_left] ||
                actions?.[MoveAction.turn_right]
                  ? 1
                  : 0)
            ),
      mayJump: mayJump && free && !this.racerService.afloat(player),
      mayFly: mayFly && free,
      ground,
      low: this.overHall(player.x, player.y)
        ? roofUnder(player.x, player.y, ground)
        : -Infinity,
    });
    if (typeof jump === "number") {
      this.racerService.cancelDrift(player);
      this.playGame("kart-saut", 1, 0.72);
      this.playGame("kart-mini-turbo", 0.7, 1.15);
      this.speedFx.trigger("drift1");
    } else if (jump === "ready") {
      this.playGame("kart-crampons", 0.5, 1.3);
    }
    if (flight === "off") {
      // (la voile se replie, l'élan du décollage gardé)
      const { glideVz } = player;
      this.glider.reset(player);
      player.glideVz = glideVz;
      this.racerService.cancelDrift(player);
      this.playGame("kart-voile", 1, 1.2);
    } else if (flight) {
      this.playGame("kart-voile-replie", 1, 1.1);
    }
    return this.kartSky.flying;
  }

  /** Le rond du stick, ou la touche : une figure, s'il est en l'air (race/figure.ts) */
  private figures(player: Racer) {
    this.controls.wholeStick(this.ringAt);
    let side: number = this.ring.tick(this.ringAt.x, this.ringAt.y);
    const key = this.controls.isDown(ControlsKey.figure);
    if (key && !this.figureKey) {
      side = this.lean > 0 ? -1 : 1;
    }
    this.figureKey = key;
    if (side && player.spinUntil <= this.tickedAt) {
      startFigure(player, side);
    }
  }

  /** Une figure à ce pas, en l'air ou à la réception : son turbo, ou l'élan perdu */
  private figureTick(racer: Racer, landed: boolean, now: number) {
    if (landed) {
      const { won, missed } = landFigure(racer);
      if (won > 0 && !this.figuresIdle(racer)) {
        this.figureBoost(racer, won);
      } else if (missed) {
        racer.accelerationLevel *= FIGURE_MISSED;
        if (racer === this.player) {
          this.playGame("kart-cale", 0.5, 1.2);
        }
      }
      return;
    }
    if (!racer.airborne) {
      return;
    }
    if (
      racer.ai &&
      racer.airTicks === FIGURE_FROM + 1 &&
      racer.spinUntil <= now &&
      roomForFigure(racer, this.terrain?.heightAt(racer.x, racer.y) ?? 0) &&
      Math.random() < AI_FIGURES
    ) {
      startFigure(racer, Math.random() < 0.5 ? -1 : 1);
    }
    // (sous la voile ou en vol : le turbo tout de suite, jamais en rafale)
    if (stepFigure(racer) && racer.glideVz !== null) {
      racer.figureRow = 0;
      if (racer.figureRest <= 0 && !this.figuresIdle(racer)) {
        racer.figureRest = FIGURE_REST;
        this.figureBoost(racer, 1);
      }
    }
  }

  /** Un défi ou la Descente du Dragon sous la voile : la figure, sans son turbo */
  private figuresIdle(racer: Racer): boolean {
    return (
      racer === this.player &&
      racer.glideVz !== null &&
      (this.challengeMarks !== null || this.aloft.race.running)
    );
  }

  private figureBoost(racer: Racer, won: number) {
    // (un turbo plus fort court déjà : gardé)
    if (racer.bonus < FIGURE_BOOST.boost) {
      this.racerService.setBonus(racer, FIGURE_BOOST.boost, figureTime(won));
    }
    if (racer === this.player) {
      this.speedFx.trigger("drift1");
    }
  }

  /**
   * Rapetisser (progression/shrink.ts). Un combat le prête : `shrinking.shrink.lend(true)`
   * (petit tant que ça dure), puis `lend(false)`
   */
  readonly shrinking = new KartShrink();
  /** Le bouton de rapetisser (null : pas acquis, ou pas ici) */
  readonly shrinkHud = signal<ShrinkHud | null>(null);
  private debugShrink = false;

  /** `hubDebug.rapetisser()` : la capacité à l'essai ; `false` : selon la partie */
  private readonly installShrink = addHubDebug("rapetisser", (on = true) => {
    this.debugShrink = on !== false;
    return this.debugShrink
      ? "rapetisser : essai (E au clavier, X à la manette, le bouton tactile)"
      : "rapetisser : selon la partie";
  });

  /**
   * Rapetisser quand on veut : la capacité gagnée, en balade, les roues au sol (ni défi,
   * ni voile, ni paroi, ni grand fond) ; en course, seulement si son tracé la prête
   */
  private mayShrink(): boolean {
    const { player } = this;
    if (this.race) {
      return this.abilities.set.lent.has("rapetisser");
    }
    return (
      (this.debugShrink || this.abilities.has("rapetisser")) &&
      this.challengeMarks === null &&
      !this.deep?.active &&
      !this.kartClimb.on &&
      !this.shoreCarry &&
      player.glideVz === null &&
      this.kartSky.jump.charge === 0 &&
      player.fallStart < 0 &&
      !this.features?.flying(player)
    );
  }

  /** Ce qu'un petit kart a sous les roues là : la route, un de ses lieux, l'herbe */
  private underWheels(x: number, y: number): number {
    const level = this.island?.heightAt(x, y) ?? 0;
    const h = this.player?.h ?? level;
    if (this.oldTree.bare(x, y, h) || this.sanctuary.bare(x, y, h)) {
      return 0;
    }
    if (tinyRoad(x, y) || (this.nookView && this.burrowed(x, y, level))) {
      return TINY_TOP;
    }
    // (le ruban déborde de ses cases : on y monte un peu avant)
    const road = (dx: number, dy: number) =>
      !!this.island?.isRoad(x + dx, y + dy);
    return road(0, 0) || road(8, 0) || road(-8, 0) || road(0, 8) || road(0, -8)
      ? ROAD_TOP
      : GRASS_TOP;
  }

  private shrinkTick(player: Racer) {
    const may = this.mayShrink();
    // (au fond ou en course : leurs coordonnées, leur place à eux)
    const apart = !this.nookView || !!this.deep?.active || !!this.race;
    const event = this.shrinking.tick(player, {
      held: this.controls.isDown(ControlsKey.shrink),
      may,
      room:
        apart ||
        (this.nooks.room(player.x, player.y, player.h) &&
          this.tiny.room(player.x, player.y, player.h) &&
          this.oldTree.room(player.x, player.y, player.h) &&
          this.sanctuary.room(player.x, player.y, player.h)),
      narrow: !apart && this.burrowed(player.x, player.y, player.h),
    });
    switch (event) {
      case "shrink": {
        this.playGame("kart-rapetisse");

        break;
      }
      case "grow": {
        this.playGame("kart-regrandit");

        break;
      }
      case "waits": {
        this.notices.push({
          kind: "hint",
          eyebrow: this.i18n.t("hud.shrink.eyebrow"),
          name: this.i18n.t("hud.shrink.waits"),
          waiting: this.i18n.t("hud.shrink.eyebrow"),
        });

        break;
      }
      // No default
    }
    if (event || this.ticks % 6 === 0) {
      // (une course qui le prête à tous : rien à toucher)
      const shown =
        (may || this.shrinking.shrink.active) &&
        this.race?.course.id !== TINY_RACE;
      const hud = shown ? this.shrinking.hud() : null;
      const last = this.shrinkHud();
      if (
        hud?.small !== last?.small ||
        hud?.gauge !== last?.gauge ||
        hud?.waiting !== last?.waiting
      ) {
        this.shrinkHud.set(hud);
      }
    }
  }

  /** Les roues d'obsidienne (progression/obsidian.ts) : la lave porte le kart un moment */
  private readonly obsidian = new KartObsidian();
  /** Leur jauge (null : pleine, ou pas acquises) */
  readonly obsidianHud = signal<ObsidianHud | null>(null);
  private readonly lavaFinds = inject(LavaFindService);
  private obsidianView: ObsidianView | null = null;
  /** Le Grand Canyon des Vents (canyon/) */
  private canyonView: CanyonView | null = null;
  /** Les Pilotis de Brumevase (brumevase/) */
  private brumevaseView: BrumevaseView | null = null;
  /** Le Golf des Géants (golf/), la partie en cours */
  private golfView: GolfView | null = null;
  private readonly golf = new GolfRound();
  /** Le Grand Dormeur (sandworm/), la ligne des caravanes en cours */
  private sandwormView: SandwormView | null = null;
  private readonly duneRun = new DuneRun();
  /** Ixcalune, la cité perdue (ixcalune/) */
  private ixcaluneView: IxcaluneView | null = null;
  /** La côte est (eastcoast/) : l'avion-cargo, la Côte noire */
  private readonly eastCoast = new EastCoast();
  /** Hautebranche, le village perché (canopy/) */
  private readonly canopy = new Canopy();
  /** Le Grand Planétaire du Bout du Monde (orrery/) */
  private readonly orrery = new Orrery();
  /** Le Cratère de la météorite, au pied du volcan (meteorite/) */
  private readonly meteorite = new Meteorite();
  /** L'aéroport de Retro City, sur son île (airport/) */
  readonly airport = new Airport();
  /** Le Stade de la Casse, à l'est de Retro City (stadium/) */
  readonly stadium = new Stadium();
  /** Le dîner de Barnabé Binocle (quests/quest.service.ts) */
  readonly soup = this.meteorite.soup;
  readonly suitcase = this.airport.suitcase;
  /** Le Camp des Montgolfières, au bord du désert (balloons/) */
  readonly balloons = new Balloons();
  readonly sulker = this.balloons.sulker;
  /** Le Bayou aux lanternes, dans les marais du sud (bayou/) */
  readonly bayou = new Bayou();
  readonly denture = this.bayou.denture;

  /** L'air chaud du camp porte le kart : en balade, ou dans un défi d'ici */
  private mayHotAir(player: Racer): boolean {
    return (
      !this.race &&
      (this.challengeMarks === null || this.balloons.play !== null) &&
      !this.kartSky.flying &&
      !this.kartClimb.on &&
      player.spinUntil <= this.tickedAt
    );
  }

  private hotAirTick(player: Racer, actions: Actions) {
    const event = this.balloons.before(
      player,
      this.mayHotAir(player),
      actions.steer ??
        (actions[MoveAction.turn_right] ? 1 : 0) -
          (actions[MoveAction.turn_left] ? 1 : 0),
      this.drivers.getCarMaxSpeed(player)
    );
    if (event === "pad" || event === "ramp") {
      this.racerService.cancelDrift(player);
      this.playGame("cratere-lance", 0.7, event === "pad" ? 1 : 1.15);
    }
  }

  /** La gravité faible du cratère : en balade seulement */
  private lightTick(player: Racer, actions: Actions) {
    const event = this.meteorite.before(
      player,
      !this.race &&
        (this.challengeMarks === null || this.meteorite.play !== null) &&
        !this.kartSky.flying &&
        !this.kartClimb.on &&
        player.spinUntil <= this.tickedAt,
      !!actions[MoveAction.jump],
      !!actions[MoveAction.go_forward],
      !!actions[MoveAction.go_backward] || !!actions[MoveAction.brake_turn],
      actions.steer ??
        (actions[MoveAction.turn_right] ? 1 : 0) -
          (actions[MoveAction.turn_left] ? 1 : 0),
      this.drivers.getCarMaxSpeed(player)
    );
    switch (event) {
      case "leap":
      case "rescue": {
        this.racerService.cancelDrift(player);
        this.playGame(
          event === "leap" ? "cratere-saut" : "cratere-double",
          1,
          0.94 + Math.random() * 0.12
        );

        break;
      }
      case "bounce": {
        this.playGame("cratere-pose", 1, 1.1);

        break;
      }
      case "land": {
        // (redescendu du geyser hors du cratère : l'atterrissage ordinaire suffit)
        if (this.meteorite.gravity.on) {
          this.playGame("cratere-pose", 0.85, 0.94 + Math.random() * 0.12);
        }

        break;
      }
      case "charge": {
        this.playGame("cratere-charge");

        break;
      }
      case "launch": {
        this.racerService.cancelDrift(player);
        this.playGame("cratere-lance");

        break;
      }
      // No default
    }
  }
  /** Le Grand Barrage des castors (dam/) */
  private readonly dam = new Dam();
  /** La Plage du Château de sable (beach/) */
  private readonly beach = new Beach();
  /** Le Grand Orchestre des Grenouilles (frogs/) */
  private readonly frogs = new Frogs();
  /** La kermesse de Tante Rustine, dans la cuvette du prélude (kermesse/) */
  private readonly kermesse = new Kermesse();
  /** La Grotte engloutie (grotto/) */
  private grottoView: GrottoView | null = null;
  private debugObsidian = false;

  /** `hubDebug.obsidienne("gue")` : devant un passage ; `false` : selon la partie */
  private readonly installObsidian = addHubDebug(
    "obsidienne",
    async (where: string | boolean = true) => {
      this.debugObsidian = where !== false;
      const passage = LAVA_PASSAGES.find((one) => one.id === where);
      if (passage) {
        const [x, y] = passage.from;
        const [tx, ty] = passage.path[0];
        const way = (Math.atan2(tx - x, ty - y) * 180) / Math.PI;
        await this.teleport(x, y, (way + 360) % 360, true);
      }
      return this.debugObsidian
        ? `roues d'obsidienne : essai ; passages : ${LAVA_PASSAGES.map((one) => one.id).join(", ")}`
        : "roues d'obsidienne : selon la partie";
    }
  );

  /** La capacité, en balade : ni course, ni combat, ni défi, ni grand fond */
  private mayBurn(): boolean {
    return (
      !this.race &&
      (this.debugObsidian || this.abilities.has("obsidienne")) &&
      this.challengeMarks === null &&
      !this.deep?.active
    );
  }

  /** Avant la conduite de ce pas : la lave le porte, ou non */
  private obsidianTick(player: Racer, terrain: TunnelTerrain) {
    const event = this.obsidian.tick(player, terrain, this.mayBurn());
    if (event === "on") {
      this.playGame("kart-lave");
    } else if (event === "soon") {
      this.playGame("kart-lave-fin");
    }
    if (event || this.ticks % 6 === 0) {
      const hud = this.obsidian.hud(this.mayBurn());
      const last = this.obsidianHud();
      if (
        hud?.gauge !== last?.gauge ||
        hud?.on !== last?.on ||
        hud?.soon !== last?.soon
      ) {
        this.obsidianHud.set(hud);
      }
    }
    const found = player.airborne ? null : lavaTreasureAt(player.x, player.y);
    if (found && this.lavaFinds.claim(found.id)) {
      if (!this.silent) {
        this.audio.synth((ctx, out) => playIsletSound(ctx, out, "chest"));
      }
      this.onClimbTreasure?.(found.name, found.coins);
    }
  }

  /** La lanterne spectrale (progression/spectral.ts) : la nuit, elle révèle et rend solide */
  private readonly lantern = new SpectralLantern();
  private readonly ghostFinds = inject(GhostFindService);
  private spectralView: SpectralView | null = null;
  private debugLantern = false;
  /** La dernière borne qui a parlé, et quand (les pas) */
  private postTold = { place: "", at: -Infinity };

  /** `hubDebug.lanterne("noyes")` : devant un lieu, à 23 h ; `false` : selon la partie */
  private readonly installLantern = addHubDebug(
    "lanterne",
    async (where: string | boolean = true) => {
      this.debugLantern = where !== false;
      const start = ghostStart(String(where));
      if (start) {
        this.debugHour(23, true);
        await this.teleport(start.x, start.y, start.way, true);
      }
      return this.debugLantern
        ? `lanterne : essai, la nuit seulement (hubDebug.hour) ; lieux : ${GHOST_CHESTS.map((one) => one.id).join(", ")}`
        : "lanterne : selon la partie";
    }
  );

  /** La capacité, en balade : ni course, ni combat, ni défi, ni grand fond */
  private mayLight(): boolean {
    return (
      !this.race &&
      (this.debugLantern || this.abilities.has("lanterne")) &&
      this.challengeMarks === null &&
      !this.deep?.active
    );
  }

  private lanternTick(player: Racer, terrain: TunnelTerrain) {
    this.lantern.reach = lanternReach(player.driver?.id);
    const event = this.lantern.tick(
      player,
      this.skyState.night,
      this.mayLight()
    );
    terrain.ghosts = this.lantern.lit ? this.lantern : null;
    if (event === "lit" && !this.silent) {
      this.playGame("kart-lanterne");
    }
    const chest = this.lantern.chest(player);
    if (chest && this.ghostFinds.claim(chest.id)) {
      if (!this.silent) {
        this.audio.synth((ctx, out) => playIsletSound(ctx, out, "chest"));
      }
      this.onClimbTreasure?.(chest.name, chest.coins);
    }
    if (this.ticks % 12 === 0) {
      this.postHint(player);
    }
  }

  /** Une borne fantôme, sa lanterne éteinte : ce qu'il faudrait (une fois en passant) */
  private postHint(player: Racer) {
    const post = this.lantern.lit || this.race ? null : postAt(player);
    if (!post || this.challengeMarks !== null) {
      return;
    }
    const told = this.postTold;
    const again = told.place !== post.place || this.ticks - told.at > 3600;
    told.place = post.place;
    told.at = this.ticks;
    if (again) {
      const known = this.debugLantern || this.abilities.has("lanterne");
      this.notices.push({
        kind: "hint",
        eyebrow: this.i18n.t("hud.ghost.eyebrow"),
        name: this.i18n.t(known ? "hud.ghost.night" : "hud.ghost.locked"),
        waiting: this.i18n.t("hud.ghost.eyebrow"),
      });
    }
  }

  /** Tombé dans la lave en balade : ce qu'il lui manquait */
  private lavaHint(player: Racer) {
    if (this.challengeMarks !== null) {
      return;
    }
    const known = this.debugObsidian || this.abilities.has("obsidienne");
    const off = obsidianOff(player.x, player.y);
    // (la jauge vidée : elle vient de le dire)
    if (known && !off) {
      return;
    }
    this.notices.push({
      kind: "hint",
      eyebrow: this.i18n.t("hud.lava.eyebrow"),
      name: this.i18n.t(known ? "hud.lava.off" : "hud.lava.locked"),
      waiting: this.i18n.t("hud.lava.eyebrow"),
    });
  }

  /** Ses passages (progression/nooks.ts) : terriers, trous de souris, tuyaux */
  private readonly nooks = new Nooks();
  private readonly nookFinds = inject(NookService);
  private nookView: NookView | null = null;
  /** Le passage dont on a déjà dit qu'il est trop étroit, tant qu'on reste devant */
  private nookTold: Nook | null = null;
  /** L'autre bout du tuyau d'à côté : son île chargée */
  private pipeEnd: { nook: Nook; ready: boolean } | null = null;

  /** `hubDebug.terrier("terrier-foret")` : devant un passage, rapetisser à l'essai */
  private readonly installNooks = addHubDebug("terrier", async (id = "") => {
    const nook = nookOf(id);
    if (!nook) {
      return `passages : ${NOOKS.map((one) => one.id).join(", ")}`;
    }
    this.debugShrink = true;
    const at = fromNook(nook, 0, -90);
    const placed = await this.teleport(at.x, at.y, nook.way, true);
    return placed
      ? `${nook.name} (${nook.x}, ${nook.y}) : rapetisse (E, X à la manette) et entre`
      : "Pas possible ici (une course en cours ?)";
  });

  /** Les passages, en balade : l'aide à l'entrée, le trésor, les tuyaux, « trop étroit » */
  private nookTick(player: Racer) {
    const nook = this.nookView && this.nooks.near(player.x, player.y);
    if (!nook) {
      this.nookTold = null;
      this.pipeEnd = null;
      return;
    }
    const aim = this.nooks.aim(player);
    if (
      aim &&
      !this.racerService.blocked(player, player.x + aim.dx, player.y + aim.dy)
    ) {
      player.x += aim.dx;
      player.y += aim.dy;
    }
    const refused = this.nooks.refused(player);
    if (refused && this.nookTold !== refused) {
      this.nookTold = refused;
      this.nookRefused();
    }
    const found = this.nooks.treasureAt(player);
    if (found?.treasure && this.nookFinds.claim(found.id)) {
      if (!this.silent) {
        this.audio.synth((ctx, out) => playIsletSound(ctx, out, "chest"));
      }
      this.onClimbTreasure?.(found.treasure.name, found.treasure.coins);
    }
    this.pipeTick(player, nook);
  }

  /** Devant une entrée miniature, trop grand : rapetisse, ou il faudrait savoir */
  private nookRefused() {
    const known = this.debugShrink || this.abilities.has("rapetisser");
    this.notices.push({
      kind: "hint",
      eyebrow: this.i18n.t("hud.nook.eyebrow"),
      name: this.i18n.t(known ? "hud.nook.shrink" : "hud.nook.locked"),
      waiting: this.i18n.t("hud.nook.eyebrow"),
    });
  }

  /** Sous terre ou au village miniature : un lieu à la taille d'un petit kart */
  private burrowed(x: number, y: number, h: number): boolean {
    return (
      this.nookView !== null &&
      (this.nooks.inside(x, y, h) !== null ||
        this.tiny.inside(x, y, h) ||
        this.oldTree.inside(x, y, h) ||
        this.sanctuary.inside(x, y, h))
    );
  }

  /** Le petit monde (tiny/) : Chapeau-Bas, son défi, ses habitants */
  readonly tiny = new HubTiny({
    save: inject(TinyService),
    award: (name, coins) => this.onClimbTreasure?.(name, coins),
    say: (key, values) =>
      this.notices.push({
        kind: "hint",
        eyebrow: this.i18n.t("hud.tiny.eyebrow"),
        name: this.i18n.t(key, values),
        waiting: this.i18n.t("hud.tiny.eyebrow"),
      }),
    sound: (id) => {
      if (id === "chest" && !this.silent) {
        this.audio.synth((ctx, out) => playIsletSound(ctx, out, "chest"));
      } else if (id !== "chest") {
        this.playGame(id === "lamp" ? "kart-anneau" : "course-victoire");
      }
    },
  });

  private tinyTick(player: Racer) {
    const aim = this.tiny.tick(player, {
      known: this.debugShrink || this.abilities.has("rapetisser"),
      free: this.challengeMarks === null,
    });
    this.nudge(player, aim);
  }

  /** Une aide à viser une petite entrée (px, sur l'île) : le kart y est ramené */
  private nudge(player: Racer, aim: { dx: number; dy: number } | null) {
    if (
      aim &&
      !this.racerService.blocked(player, player.x + aim.dx, player.y + aim.dy)
    ) {
      player.x += aim.dx;
      player.y += aim.dy;
    }
  }

  /** L'Allée des Mille Toriis (torii/) : ses sept cloches et leur air, le gong de l'îlot */
  readonly toriis = new HubToriis({
    rung: ({ bell, count, all }) => {
      const gong = this.toriis.bells.bells[bell].hung === "gong";
      if (gong) {
        this.playGame("toriis-gong");
      }
      const note = noteRate("toriis-cloche", count - 1);
      this.playGame("toriis-cloche", 1, note, gong ? 0.35 : 0);
      this.notices.push({
        kind: "hint",
        eyebrow: this.i18n.t("hud.place.toriis"),
        name: all
          ? this.i18n.t("hud.toriis.all")
          : this.i18n.t("hud.toriis.bell", { count }),
        waiting: this.i18n.t("hud.place.toriis"),
      });
      if (all) {
        this.playGame("course-victoire", 1, 1, 0.8);
        if (this.climbFinds.claim(CARILLON.id)) {
          this.onClimbTreasure?.(CARILLON.name, CARILLON.coins);
        }
      }
    },
  });

  /** Le Relais des Quatre Vents (relay/) : ses souffleries, ses quatre jardins */
  readonly relay = new HubRelay({
    blew: (event, count) => {
      if (event === "blown") {
        this.playGame("lieu-champignon");
        return;
      }
      this.playGame(event === "all" ? "course-victoire" : "course-porte");
      this.notices.push({
        kind: "hint",
        eyebrow: this.i18n.t("hud.relay.eyebrow"),
        name:
          event === "all"
            ? this.i18n.t("hud.relay.all")
            : this.i18n.t("hud.relay.garden", { count }),
        waiting: this.i18n.t("hud.relay.eyebrow"),
      });
      if (event === "all" && this.climbFinds.claim(WINDS_PRIZE.id)) {
        this.onClimbTreasure?.(
          this.i18n.language() === "en" ? WINDS_PRIZE.nameEn : WINDS_PRIZE.name,
          WINDS_PRIZE.coins
        );
      }
    },
  });

  /** Les trésors légendaires (treasures/) et leur musée (museum/) */
  readonly treasures = new HubTreasures({
    save: inject(TreasureService),
    wing: inject(CupWingService),
    lit: () => this.lantern.lit,
    tell: (event, last) => this.treasureNews(event, last),
    collected: (coins) => {
      this.playGame("course-public");
      this.playGame("course-victoire", 1, 1, 0.6);
      this.treasureNotice(this.i18n.t("hud.treasure.collected"));
      this.onClimbTreasure?.(this.i18n.t("hud.treasure.collection"), coins);
    },
  });

  private treasureNotice(name: string) {
    const eyebrow = this.i18n.t("hud.treasure.eyebrow");
    this.notices.push({ kind: "hint", eyebrow, name, waiting: eyebrow });
  }

  private treasureNews(event: HuntEvent, last: boolean) {
    switch (event.kind) {
      case "near": {
        this.playGame("kart-lanterne", 0.45, 1.25);

        break;
      }
      case "light": {
        this.playGame("kart-anneau", 0.8, 0.9 + 0.12 * event.count);

        break;
      }
      case "open": {
        this.playGame("course-porte");
        this.treasureNotice(this.i18n.t("hud.treasure.open"));

        break;
      }
      case "lost": {
        this.playGame("kart-lave-fin", 0.5);
        this.treasureNotice(this.i18n.t("hud.treasure.lost"));

        break;
      }
      default: {
        const { name, nameEn } = event.treasure;
        if (!this.silent) {
          this.audio.synth((ctx, out) => playIsletSound(ctx, out, "chest"));
        }
        this.playGame("course-victoire", 1, 1, 0.4);
        this.onClimbTreasure?.(
          this.i18n.language() === "en" ? nameEn : name,
          event.coins
        );
        this.treasureNotice(
          this.i18n.t(last ? "hud.treasure.last" : "hud.treasure.found")
        );
      }
    }
  }

  /**
   * `hubDebug.tresor("ville")` : à l'indice ; `("ville", "cachette")` : devant la cachette,
   * capacités prêtées ; `("tout")`, `("rien")` : tout trouver, tout oublier
   */
  private readonly installTreasures = addHubDebug(
    "tresor",
    async (id = "", where = "indice") => {
      const { save } = this.treasures;
      if (id === "tout" || id === "rien") {
        save.import(id === "tout" ? TREASURES.map((one) => one.id) : []);
        return `trésors : ${save.count()} sur ${TREASURES.length}`;
      }
      const spot = treasureSpot(id, where);
      if (!spot) {
        const list = Object.keys(HIDEOUT_STARTS).join(", ");
        return `trésors : ${list}, tout, rien ; ensuite "indice" ou "cachette"`;
      }
      this.lendAll();
      this.debugLantern = true;
      this.debugObsidian = true;
      return (await this.placeApart(spot.x, spot.y, spot.h, spot.way)) === null
        ? "Pas possible ici (une course en cours ?)"
        : `${id}, ${where} (${Math.round(spot.x)}, ${Math.round(spot.y)}), capacités prêtées`;
    }
  );

  /** Un vent du relais porte le kart : il le pousse et le tourne vers son jardin */
  private relayTick(player: Racer) {
    const push = this.relay.tick(
      player,
      !this.race && this.challengeMarks === null
    );
    if (push) {
      this.nudge(player, push);
      player.rotation = (player.rotation + push.turn + 360) % 360;
      player.heading = (player.heading + push.turn + 360) % 360;
    }
  }

  /** Le Grand Prix Riviera (riviera/) : son quai, son port, son palace, sa galerie */
  readonly riviera = new HubRiviera();
  /** Le palais de la Soirée de Gala (gala/) : ses ailes, sa cour, son jardin */
  readonly gala = new HubGala();
  /** Où l'on est dans la Vallée des forges : la fonderie, un atelier, la place */
  private forgeName(x: number, y: number): string | null {
    const place = this.forges.place(x, y, this.player?.h ?? 0);
    return place && this.i18n.t(`hud.place.forges.${place}`);
  }

  /** La Vallée des forges (forges/) : sa grande fonderie, son pont de lave */
  readonly forges = new HubForges({
    play: (id, volume, rate, delay) => this.playGame(id, volume, rate, delay),
    tell: (what) =>
      this.notices.push({
        kind: "hint",
        eyebrow: this.i18n.t("hud.place.forges.train"),
        name: this.i18n.t(
          what === "aboard" ? "hud.forges.aboard" : "hud.forges.brake"
        ),
        waiting: this.i18n.t("hud.place.forges.train"),
      }),
  });
  /** Le wagon plat du petit train : le kart posé dessus va avec lui */
  private forgeTick(player: Racer) {
    const ride = this.forges.tick(player);
    if (ride) {
      this.nudge(player, ride);
      player.rotation = (player.rotation + ride.turn + 360) % 360;
      player.heading = (player.heading + ride.turn + 360) % 360;
    }
  }
  private galaName(x: number, y: number): string | null {
    const place = this.gala.place(x, y, this.player?.h ?? 0);
    return place && this.i18n.t(`hud.place.gala.${place}`);
  }

  /** La Foire aux Mille Ampoules (fair/) : sa roue, son manège, ses quilles */
  readonly fair = new HubFair({
    tell: (news) => this.fairNews(news),
    heard: (what) =>
      this.playGame(what === "quilles" ? "foire-quilles" : "foire-monte"),
    prize: (id) => {
      const prize = FAIR_PRIZES[id];
      if (this.climbFinds.claim(prize.id)) {
        this.onClimbTreasure?.(prize.name, prize.coins);
      }
    },
  });

  /** La nacelle, le manège : le kart posé dessus va avec eux */
  private fairTick(player: Racer) {
    const carried = this.fair.tick(player);
    if (carried) {
      this.nudge(player, carried);
      player.rotation = (player.rotation + carried.turn + 360) % 360;
      player.heading = (player.heading + carried.turn + 360) % 360;
    }
  }

  private fairNews(news: FairNews) {
    const strike = news.kind === "pins" && news.count === 10;
    if (strike || (news.kind === "ring" && news.ring === 0)) {
      this.playGame("course-victoire");
    } else if (news.kind !== "pins") {
      // (les quilles se sont déjà entendues au choc)
      this.playGame(news.kind === "ring" ? "foire-anneau" : "foire-monte");
    }
    this.notices.push({
      kind: "hint",
      eyebrow: this.i18n.t("hud.place.fair"),
      name:
        news.kind === "aboard"
          ? this.i18n.t("hud.fair.aboard")
          : news.kind === "ring"
            ? this.i18n.t(news.ring ? "hud.fair.ring" : "hud.fair.bullseye")
            : strike
              ? this.i18n.t("hud.fair.strike")
              : this.i18n.t("hud.fair.pins", { count: news.count }),
      waiting: this.i18n.t("hud.place.fair"),
    });
  }

  /** Les racines du vieil arbre (oldtree/) : ses galeries, sa branche, son peuple */
  readonly oldTree = new HubOldTree({
    claim: () => this.nookFinds.claim(OLD_TREE.id),
    found: () => this.nookFinds.has(OLD_TREE.id),
    award: (name, coins) => this.onClimbTreasure?.(name, coins),
    refuse: () => this.nookRefused(),
    chest: () => {
      if (!this.silent) {
        this.audio.synth((ctx, out) => playIsletSound(ctx, out, "chest"));
      }
    },
  });

  /** Le sanctuaire des Quatre Sceaux (sanctuary/) : ses quatre épreuves, son cœur */
  readonly sanctuary = new HubSanctuary({
    save: inject(SanctuaryService),
    owns: (id) => this.abilities.has(id) || this.debugSeals,
    award: (medal, coins) =>
      this.onClimbTreasure?.(
        this.i18n.t("hud.seals.coins", {
          medal: this.i18n.t(`hud.deep.medal.${medal}`),
        }),
        coins
      ),
    won: (coins) =>
      this.onClimbTreasure?.(this.i18n.t("hud.seals.success"), coins),
    say: (key, values) =>
      this.notices.push({
        kind: "hint",
        eyebrow: this.i18n.t("hud.seals.eyebrow"),
        name: this.i18n.t(key, values),
        waiting: this.i18n.t("hud.seals.eyebrow"),
      }),
    refuse: () => this.nookRefused(),
    sound: (id) => this.playGame(SANCTUARY_SOUNDS[id]),
    carry: (spot) => this.carryTo(spot),
  });
  /** Les quatre sceaux prêtés par la console (hubDebug.lieu) */
  private debugSeals = false;

  /** Un pas dans l'eau de la nef : vrai s'il y nage */
  private sanctuarySwim(player: Racer, now: number): boolean {
    if (!this.sanctuary.shown) {
      return false;
    }
    const actions = this.controls.getAction();
    player.prevH = player.h;
    if (!this.sanctuary.swim(player, actions)) {
      return false;
    }
    this.roamActions = actions;
    this.foldSail(player);
    this.racerService.cancelDrift(player);
    this.terrain?.attend(player.h);
    this.defineDriverPic(actions, now);
    return true;
  }

  // ---- Le Grand Tour, les montagnes russes (kermesse/coaster.ts) ----

  /** Sur le quai : on peut monter */
  readonly coasterNear = signal(false);
  /** Le tour en cours : ses anneaux, où il en est ; null : à terre */
  readonly coasterHud = signal<CoasterHud | null>(null);
  /** Le tour qui vient de finir : combien d'anneaux (la page le raconte) */
  readonly coasterDone = signal<{ rings: number } | null>(null);

  boardCoaster(): boolean {
    const { player } = this;
    const { coaster } = this.kermesse;
    if (!player || this.race || !coaster.near(player.x, player.y, player.h)) {
      return false;
    }
    this.letGo(player);
    this.racerService.cancelDrift(player);
    player.airborne = false;
    player.vz = 0;
    player.accelerationLevel = 0;
    coaster.board(player);
    this.safe = { x: EXIT.x, y: EXIT.y, rotation: EXIT.rotation, h: FLOOR };
    this.coasterNear.set(false);
    this.coasterHud.set(coaster.hud());
    this.playGame("foire-monte");
    return true;
  }

  private leaveCoaster() {
    this.kermesse.coaster.leave();
    if (this.coasterHud()) {
      this.coasterHud.set(null);
    }
    this.coasterNear.set(false);
  }

  private coasterTick(player: Racer, now: number): boolean {
    const { coaster } = this.kermesse;
    if (!coaster.on) {
      const near =
        this.kermesse.on && coaster.near(player.x, player.y, player.h);
      if (near !== this.coasterNear()) {
        this.coasterNear.set(near);
      }
      return false;
    }
    const actions = this.controls.getAction();
    const steer =
      actions.steer ??
      (actions[MoveAction.turn_right] ? 1 : 0) -
        (actions[MoveAction.turn_left] ? 1 : 0);
    const { ring, done } = coaster.tick(player, steer, PHYSICS_STEP / 1000);
    this.roamActions = actions;
    this.terrain?.attend(player.h);
    this.defineDriverPic(actions, now);
    if (ring >= 0) {
      this.playGame("kart-anneau", 0.7);
    }
    if (done >= 0) {
      this.coasterDone.set({ rings: done });
    }
    if (!coaster.on) {
      this.terrain?.place(player.x, player.y, undefined);
      this.racerService.resetHeight(player);
      this.coasterHud.set(null);
    } else if (ring >= 0 || this.ticks % 12 === 0) {
      this.coasterHud.set(coaster.hud());
    }
    return true;
  }

  // ---- Les promenades guidées (rides/ride.ts) : l'avion, la montgolfière ----

  private readonly guides: readonly RideHost[] = [
    this.airport,
    this.balloons,
    this.bayou,
  ];
  /** Celle où l'on est, ou la dernière */
  private guide: RideHost = this.airport;
  /** Tout près d'elle : on peut monter ; null : d'aucune */
  readonly tourNear = signal<RideId | null>(null);
  /** La promenade en cours ; null : à terre */
  readonly tourHud = signal<RideHud | null>(null);

  boardTour(): boolean {
    const { player } = this;
    const host = player && !this.race && this.guideNear(player);
    if (!player || !host) {
      return false;
    }
    this.letGo(player);
    this.guide = host;
    const { tour } = host;
    this.racerService.cancelDrift(player);
    player.airborne = false;
    player.vz = 0;
    player.accelerationLevel = 0;
    tour.board(player);
    this.safe = { ...tour.shore };
    this.tourNear.set(null);
    this.tourHud.set(tour.hud());
    return true;
  }

  private guideNear({ x, y, h }: Racer): RideHost | null {
    return this.guides.find((one) => one.on && one.tour.near(x, y, h)) ?? null;
  }

  /** L'atterrissage de précision : d'un coup dans l'avion, au-dessus de la cible */
  private dropFromTour() {
    const { player } = this;
    if (!player || this.race) {
      return;
    }
    this.letGo(player);
    this.racerService.cancelDrift(player);
    player.airborne = false;
    player.vz = 0;
    player.accelerationLevel = 0;
    this.guide = this.airport;
    this.airport.tour.drop(player);
    this.tourNear.set(null);
    this.tourHud.set(this.airport.tour.hud());
  }

  private readonly drawn = { x: 0, y: 0, h: 0, rotation: 0 };
  /** Le kart tel qu'il est à cette image, pour ce qu'il porte */
  private drawnKart(x: number, y: number) {
    const { player, drawn } = this;
    if (!player) {
      return null;
    }
    drawn.x = x;
    drawn.y = y;
    drawn.h = player.h;
    drawn.rotation = player.rotation;
    return drawn;
  }

  private leaveTour() {
    this.guide.leave();
    if (this.tourHud()) {
      this.tourHud.set(null);
    }
    this.tourNear.set(null);
  }

  private tourTick(player: Racer, now: number): boolean {
    const { tour } = this.guide;
    if (!tour.aboard) {
      const near = this.guideNear(player)?.tour.id ?? null;
      if (near !== this.tourNear()) {
        this.tourNear.set(near);
      }
      if (tour.sailing && !player.airborne) {
        tour.sailing = false;
      }
      this.nudge(
        player,
        this.airport.on ? this.airport.traffic.wheels(player) : null
      );
      return false;
    }
    const actions = this.controls.getAction();
    const steer =
      actions.steer ??
      (actions[MoveAction.turn_right] ? 1 : 0) -
        (actions[MoveAction.turn_left] ? 1 : 0);
    const event = tour.tick(
      player,
      steer,
      !!actions[MoveAction.jump],
      PHYSICS_STEP / 1000
    );
    this.roamActions = actions;
    this.terrain?.attend(player.h);
    this.defineDriverPic(actions, now);
    if (event) {
      this.terrain?.place(player.x, player.y, undefined);
      this.tourHud.set(null);
      if (event === "jump") {
        // (la voile prêtée s'ouvre au premier pas : glide)
        player.airborne = true;
        player.airTicks = GLIDE_OPEN_TICKS;
        player.vz = -0.3;
        player.accelerationLevel = this.drivers.getCarMaxSpeed(player);
        this.terrain?.attend(player.h);
      } else {
        this.racerService.resetHeight(player);
      }
    } else if (this.ticks % 10 === 0) {
      const hud = tour.hud();
      const shown = this.tourHud();
      if (hud.open !== shown?.open || hud.share !== shown.share) {
        this.tourHud.set(hud);
      }
    }
    return true;
  }

  /** Le kart posé d'un coup non loin de là (une rune) : tout y est déjà chargé */
  private carryTo({ x, y, h, way }: WildSpot) {
    const { player } = this;
    player.x = player.prevX = x;
    player.y = player.prevY = y;
    player.rotation = player.prevRotation = player.heading = way;
    player.angle = MathUtils.degToRad(way);
    player.speed = 0;
    player.accelerationLevel = 0;
    this.foldSail(player);
    this.shrinking.reset(player);
    this.kartClimb.reset();
    this.racerService.cancelDrift(player);
    this.terrain?.place(x, y, undefined);
    this.liftTo(h);
    this.safe = { x, y, rotation: way, h };
    this.props.update(x, y, true);
    this.weather?.snap();
    this.resolution.settle();
  }

  /** Le circuit miniature : tous à la taille du joueur, les pétales qui lancent */
  private tinyRaceTick(race: HubRace) {
    if (race.course.id !== TINY_RACE) {
      return;
    }
    // (prêtée dès la grille ; la fin de la course la reprend : letGo)
    this.shrinking.shrink.lend(true);
    for (const racer of race.racers) {
      racer.size = this.player.size;
      const on = !race.remotes.has(racer) && onPetal(racer.x, racer.y);
      if (on && !this.petals.has(racer)) {
        this.padBoost(racer);
      }
      if (on) {
        this.petals.add(racer);
      } else {
        this.petals.delete(racer);
      }
    }
  }

  /** Les karts sur un pétale : lancés une fois, en y entrant */
  private readonly petals = new WeakSet<Racer>();

  /** `hubDebug.miniature()` : à l'arche du circuit miniature */
  private readonly installTinyRace = addHubDebug("miniature", async () => {
    const { x, y } = tinySite();
    this.debugShrink = true;
    const placed = await this.teleport(x, y + 45, 180, true);
    return placed
      ? `Au ras des pâquerettes (${x}, ${y}) : passe l'arche, ou hubDebug.race("${TINY_RACE}")`
      : "Pas possible ici (une course en cours ?)";
  });

  /** `hubDebug.village("dedans")` : au village miniature, rapetisser à l'essai */
  private readonly installTiny = addHubDebug(
    "village",
    async (where = "dehors") => {
      const spot = HubTiny.spots()[where];
      if (!spot) {
        return `village miniature : ${Object.keys(HubTiny.spots()).join(", ")}`;
      }
      this.debugShrink = true;
      const placed = await this.teleport(spot.x, spot.y, spot.way, true);
      return placed
        ? `Chapeau-Bas, ${where} (${Math.round(spot.x)}, ${Math.round(spot.y)}) : rapetisse (E, X à la manette)`
        : "Pas possible ici (une course en cours ?)";
    }
  );

  /** Un tuyau : l'autre bout chargé dès qu'on approche, puis on y passe */
  private pipeTick(player: Racer, nook: Nook) {
    const { island } = this;
    const out = nook.to ? nookOf(nook.to) : undefined;
    if (!out || !island) {
      return;
    }
    if (this.pipeEnd?.nook !== out) {
      const end = { nook: out, ready: false };
      this.pipeEnd = end;
      void island.ensureAround(out.x, out.y, 1200).then(() => {
        end.ready = true;
      });
    }
    const cross = this.pipeEnd.ready ? this.nooks.crossing(player) : null;
    if (!cross) {
      return;
    }
    const { x, y, rotation, h } = cross;
    const slide = player.heading - player.rotation;
    player.x = player.prevX = x;
    player.y = player.prevY = y;
    player.rotation = player.prevRotation = rotation;
    player.heading = rotation + slide;
    player.angle = MathUtils.degToRad(rotation);
    this.terrain?.place(x, y, undefined);
    this.liftTo(h);
    const mouth = fromNook(out, 0, -30);
    this.safe = {
      ...mouth,
      rotation: (out.way + 180) % 360,
      h: nookFloor(out, 0, -30),
    };
    this.cameraGround = h;
    this.pipeEnd = null;
    for (let k = 0; k < 40 && !this.chunks.ready(x, y); k++) {
      this.chunks.update(x, y, LOAD_BUILD_BUDGET);
    }
    this.streets?.update(x, y, LOAD_BUILD_BUDGET);
    this.props.update(x, y, true);
    this.weather?.snap();
    this.hudAt = 0;
    this.resolution.settle();
    this.playGame("kart-voile-replie", 0.8, 1.5);
  }

  /** The claw tyres (progression/kart-climb.ts): the marked walls, the kart on them */
  private readonly kartClimb = new KartClimb();
  private debugClimb = false;

  private readonly installClimb = addHubDebug(
    "griffes",
    async (where: string | boolean = true) => {
      this.debugClimb = where !== false;
      const wall = CLIMB_WALLS.find((one) => one.id === where);
      if (wall) {
        const at = wallSpot(wall, 0, -60);
        await this.teleport(at.x, at.y, wall.way, true);
      }
      return this.debugClimb
        ? `pneus à griffes : essai ; parois : ${CLIMB_WALLS.map((one) => one.id).join(", ")}`
        : "pneus à griffes : selon la partie";
    }
  );

  /** `hubDebug.cimes("ermitage")` : au pied d'un lieu à grimper ; `true` : en haut */
  private readonly installSites = addHubDebug(
    "cimes",
    async (id?: string, top = false) => {
      const site = CLIMB_SITES.find((one) => one.id === id);
      if (!site) {
        return `lieux à grimper : ${CLIMB_SITES.map((one) => one.id).join(", ")} ; en haut : hubDebug.cimes("ermitage", true)`;
      }
      this.debugClimb = true;
      const { x, y, z, turn } = top
        ? site.summit
        : { x: 0, y: -88, z: 0, turn: 0 };
      const at = onMap(site, x, y);
      const done = await this.placeApart(
        at.x,
        at.y,
        site.base + z,
        wayOf(site, turn)
      );
      return done
        ? `${site.id} (${Math.round(at.x)}, ${Math.round(at.y)}), griffes prêtées`
        : "Pas possible ici (une course en cours ?)";
    }
  );

  /**
   * The kart may climb: the ability won, in a free ride (not in a challenge: no short
   * cut, the records kept fair), or lent by the race's course, the boss's fight
   */
  private mayClimb(): boolean {
    if (this.abilities.set.lent.has("grimpeur")) {
      return true;
    }
    return (
      !this.race &&
      (this.challengeMarks === null ||
        challengePowers(this.challengeMarks.challenge).includes("grimpeur")) &&
      this.hasPower("grimpeur")
    );
  }

  /** Une capacité gagnée, ou à l'essai depuis la console (un défi qui la demande s'ouvre) */
  readonly hasPower = (id: AbilityId): boolean =>
    this.abilities.has(id) ||
    (id === "grimpeur" && this.debugClimb) ||
    (id === "planeur" && this.debugGlider) ||
    (id === "super-saut" && this.debugSuperJump) ||
    (id === "vol" && this.debugFlight);

  /** The player's kart on a marked wall this tick: driven by its claws only */
  private climbs(
    player: Racer,
    actions: Partial<Record<MoveAction, boolean>>
  ): boolean {
    const on = this.kartClimb.drive(
      player,
      actions,
      {
        may: this.mayClimb(),
        hit: player.spinUntil > this.tickedAt,
        max: this.drivers.getCarMaxSpeed(player),
        ground: this.dryGround,
      },
      this.climbEvent
    );
    if (on) {
      // (gripped in the middle of a hop: its drift begins 0.3 s later, on the wall)
      this.racerService.cancelDrift(player);
    }
    return on;
  }

  private readonly dryGround = (x: number, y: number): number =>
    this.terrain?.rideAt(x, y) ?? 0;

  private readonly climbEvent = (event: ClimbEvent) => {
    if (event === "grip") {
      this.foldSail(this.player);
      this.playGame("kart-griffes");
    } else if (event === "hop") {
      // (the key that let it go of the wall: not its sail opened into the rock)
      this.glider.spend();
    } else if (event === "refused" && !this.clawsKnown()) {
      this.notices.push({
        kind: "hint",
        eyebrow: this.i18n.t("hud.climb.eyebrow"),
        name: this.i18n.t("hud.climb.locked"),
        waiting: this.i18n.t("hud.climb.eyebrow"),
      });
    }
  };

  /** The claws won, or lent just before (blown out of the nest): no hint to get them */
  private clawsKnown(): boolean {
    const foe = this.bossFight()?.foe;
    return (
      this.abilities.set.owned.has("grimpeur") ||
      (foe instanceof Aigle && foe.thrown) ||
      (foe instanceof Carpe && foe.lendsClaws)
    );
  }

  /** A treasure on top of a marked wall, in a free ride: told once */
  private climbTreasure(player: Racer) {
    if (player.airborne) {
      return;
    }
    const wall = ClimbView.treasureAt(
      CLIMB_WALLS,
      player.x,
      player.y,
      player.h
    );
    if (wall?.treasure && this.climbFinds.claim(wall.id)) {
      if (!this.silent) {
        this.audio.synth((ctx, out) => playIsletSound(ctx, out, "chest"));
      }
      this.onClimbTreasure?.(wall.treasure.name, wall.treasure.coins);
    }
  }

  /** Les pneus à crampons (progression/kart-studs.ts) : la glace, ses langues */
  private readonly studs = new KartStuds();

  /** `hubDebug.crampons("langue-glacier")` : au pied d'une langue de glace */
  private readonly installStuds = addHubDebug(
    "crampons",
    async (where: string | boolean = true) => {
      this.studs.debug = where !== false;
      const foot = this.studs.foot(where);
      if (foot) {
        await this.teleport(foot.x, foot.y, foot.way, true);
      }
      return this.studs.told();
    }
  );

  /** De la glace sous ce point : celle de l'île, ou une langue */
  private readonly icy = (x: number, y: number): boolean =>
    this.terrain?.icyAt(x, y) ?? false;

  /** Gagnés, en balade libre (ni défi : pas de raccourci) ; ou prêtés */
  private mayStud(): boolean {
    return (
      this.abilities.set.lent.has("crampons") ||
      (!this.race &&
        this.challengeMarks === null &&
        (this.studs.debug || this.abilities.has("crampons")))
    );
  }

  private studsTick(player: Racer) {
    const event = this.studs.tick(player, this.mayStud(), this.icy, (dx, dy) =>
      this.racerService.push(player, dx, dy)
    );
    if (event === "grip") {
      this.playGame("kart-crampons");
    } else if (event === "refused" && !this.abilities.has("crampons")) {
      this.notices.push({
        kind: "hint",
        eyebrow: this.i18n.t("hud.frost.eyebrow"),
        name: this.i18n.t("hud.frost.locked"),
        waiting: this.i18n.t("hud.frost.eyebrow"),
      });
    }
  }

  /** Le Grand Dormeur : une dune de plus d'affilée, la ligne entière et sa prime */
  private sandwormTick(player: Racer) {
    if (
      this.sandwormView === null ||
      this.race ||
      this.challengeMarks !== null
    ) {
      return;
    }
    const event = this.duneRun.tick(player);
    if (event === null || event === "lost") {
      return;
    }
    const { count } = this.duneRun;
    if (event === "leap") {
      this.playGame("course-porte");
      return;
    }
    this.notices.push({
      kind: "hint",
      eyebrow: this.i18n.t("hud.sandworm.eyebrow"),
      name: this.i18n.t("hud.sandworm.line", { n: count }),
      waiting: this.i18n.t("hud.sandworm.eyebrow"),
    });
    this.playGame("course-public");
    this.sandwormView.wake();
    if (this.climbFinds.claim(CARAVAN_PRIZE.id)) {
      this.onClimbTreasure?.(
        this.i18n.language() === "en"
          ? CARAVAN_PRIZE.nameEn
          : CARAVAN_PRIZE.name,
        CARAVAN_PRIZE.coins
      );
    }
  }

  /** Le Golf des Géants : une coupe de plus au tableau, l'Évier qui recrache */
  private golfTick(player: Racer) {
    if (this.golfView === null || this.race || this.challengeMarks !== null) {
      return;
    }
    const cup = this.golf.tick(player);
    if (cup >= 0) {
      const { count, complete, done } = this.golf;
      this.notices.push({
        kind: "hint",
        eyebrow: this.i18n.t("hud.golf.eyebrow"),
        name: this.i18n.t("hud.golf.cup", {
          n: cup + 1,
          done: count,
          all: done.length,
        }),
        waiting: this.i18n.t("hud.golf.eyebrow"),
      });
      this.playGame(complete ? "course-public" : "course-porte");
      if (complete && this.climbFinds.claim(GOLF_PRIZE.id)) {
        this.onClimbTreasure?.(
          this.i18n.language() === "en" ? GOLF_PRIZE.nameEn : GOLF_PRIZE.name,
          GOLF_PRIZE.coins
        );
      }
    }
    const vz = spitOf(player);
    if (vz > 0) {
      player.airborne = true;
      player.airTicks = 0;
      player.vz = vz;
      player.accelerationLevel = Math.max(
        player.accelerationLevel,
        this.drivers.getCarMaxSpeed(player) * SPIT_PACE
      );
      this.playGame("lieu-champignon");
    }
  }

  /** Le nom de la côte est là où l'on roule (null ailleurs) */
  private eastName(x: number, y: number): string | null {
    const key = this.eastCoast.zone(x, y, this.player?.h ?? 0);
    return key && this.i18n.t(key);
  }

  /** Hautebranche : le toboggan qui entraîne, le Grand Carillon et sa prime */
  private canopyTick(player: Racer) {
    if (!this.canopy.on || this.race || this.challengeMarks !== null) {
      return;
    }
    const event = this.canopy.tick(player, this.drivers.getCarMaxSpeed(player));
    if (this.canopy.launched) {
      this.playGame("perche-toboggan");
    }
    if (!event) {
      return;
    }
    const { round } = this.canopy;
    this.notices.push({
      kind: "hint",
      eyebrow: this.i18n.t("hud.canopy.eyebrow"),
      name:
        event === "perdu"
          ? this.i18n.t("hud.canopy.silent")
          : this.i18n.t(
              event === "gagne" ? "hud.canopy.all" : "hud.canopy.bell",
              {
                done: round.count,
                all: round.done.length,
                left: round.seconds,
              }
            ),
      waiting: this.i18n.t("hud.canopy.eyebrow"),
    });
    if (event === "perdu") {
      this.playGame("perche-perdu");
    } else {
      const note = noteRate("perche-cloche", round.count - 1);
      this.playGame("perche-cloche", 1, note);
    }
    if (event === "gagne") {
      this.playGame("course-public", 1, 1, 0.6);
    }
    if (event === "gagne" && this.climbFinds.claim(CHIME_PRIZE.id)) {
      this.onClimbTreasure?.(
        this.i18n.language() === "en" ? CHIME_PRIZE.nameEn : CHIME_PRIZE.name,
        CHIME_PRIZE.coins
      );
    }
  }

  /** Le Grand Planétaire : une planète pousse le kart, la Grande Casserole et sa prime */
  private orreryTick(player: Racer) {
    if (!this.orrery.on) {
      return;
    }
    this.nudge(player, this.orrery.turn(player));
    if (this.race || this.challengeMarks !== null) {
      return;
    }
    const { round } = this.orrery;
    const event = round.tick(player);
    if (!event) {
      return;
    }
    this.notices.push({
      kind: "hint",
      eyebrow: this.i18n.t("hud.orrery.eyebrow"),
      name:
        event === "etoile"
          ? this.i18n.t("hud.orrery.star", {
              done: round.count,
              all: STARS.length,
              left: round.seconds,
            })
          : this.i18n.t(
              event === "gagne" ? "hud.orrery.all" : "hud.orrery.dark"
            ),
      waiting: this.i18n.t("hud.orrery.eyebrow"),
    });
    if (event !== "perdu") {
      this.playGame(event === "gagne" ? "course-public" : "course-porte");
    }
    if (event === "gagne" && this.climbFinds.claim(STAR_PRIZE.id)) {
      this.onClimbTreasure?.(
        this.i18n.language() === "en" ? STAR_PRIZE.nameEn : STAR_PRIZE.name,
        STAR_PRIZE.coins
      );
    }
  }

  /** Le Grand Orchestre : les tambours qui lancent le kart, la série des cinq et sa prime */
  private frogsTick(player: Racer) {
    if (!this.frogs.on || this.race || this.challengeMarks !== null) {
      return;
    }
    const step = this.frogs.tick(
      player,
      this.drivers.getCarMaxSpeed(player) * 0.6
    );
    this.nudge(player, step);
    if (this.frogs.struck >= 0) {
      this.playGame("grenouilles-lame", 1, barRate(this.frogs.struck));
    }
    const { event } = step;
    if (!event) {
      return;
    }
    const { count } = this.frogs.round;
    if (event === "rate") {
      this.playGame("grenouilles-rate");
    } else {
      this.foldSail(player);
      const note = noteRate("grenouilles-tambour", count - 1);
      this.playGame("grenouilles-tambour", 1, note);
    }
    if (event === "touche" && (count < 2 || this.frogs.round.shine > 0)) {
      return;
    }
    this.notices.push({
      kind: "hint",
      eyebrow: this.i18n.t("hud.frogs.eyebrow"),
      name:
        event === "gagne"
          ? this.i18n.t("hud.frogs.won")
          : event === "rate"
            ? this.i18n.t("hud.frogs.lost")
            : this.i18n.t("hud.frogs.count", { count }),
      waiting: this.i18n.t("hud.frogs.eyebrow"),
    });
    if (event === "gagne") {
      this.playGame("course-public");
      if (this.climbFinds.claim(DRUM_PRIZE.id)) {
        this.onClimbTreasure?.(
          this.i18n.language() === "en" ? DRUM_PRIZE.nameEn : DRUM_PRIZE.name,
          DRUM_PRIZE.coins
        );
      }
    }
  }

  /** La Plage du Château de sable : le saut de la pelle et sa prime */
  private beachTick(player: Racer) {
    if (!this.beach.on || this.race || this.challengeMarks !== null) {
      return;
    }
    const event = this.beach.tick(player);
    if (!event) {
      return;
    }
    this.notices.push({
      kind: "hint",
      eyebrow: this.i18n.t("hud.beach.eyebrow"),
      name: this.i18n.t(LEAP_TOLD[event]),
      waiting: this.i18n.t("hud.beach.eyebrow"),
    });
    if (event === "gagne") {
      this.playGame("course-public");
      if (this.climbFinds.claim(TOWEL_PRIZE.id)) {
        this.onClimbTreasure?.(
          this.i18n.language() === "en" ? TOWEL_PRIZE.nameEn : TOWEL_PRIZE.name,
          TOWEL_PRIZE.coins
        );
      }
    }
  }

  /** Le Grand Barrage : la gouttière qui entraîne, la Grande Glissade et sa prime */
  private damTick(player: Racer) {
    if (!this.dam.on || this.race || this.challengeMarks !== null) {
      return;
    }
    const event = this.dam.tick(player, this.drivers.getCarMaxSpeed(player));
    if (!event) {
      return;
    }
    this.notices.push({
      kind: "hint",
      eyebrow: this.i18n.t("hud.dam.eyebrow"),
      name: this.i18n.t(SLIDE_TOLD[event], {
        time: this.dam.run.seconds,
        limit: RUN_TIME / 60,
      }),
      waiting: this.i18n.t("hud.dam.eyebrow"),
    });
    if (event === "part" || event === "gagne") {
      this.playGame(event === "gagne" ? "course-public" : "course-porte");
    }
    if (event === "gagne" && this.climbFinds.claim(SLIDE_PRIZE.id)) {
      this.onClimbTreasure?.(
        this.i18n.language() === "en" ? SLIDE_PRIZE.nameEn : SLIDE_PRIZE.name,
        SLIDE_PRIZE.coins
      );
    }
  }

  /** La côte est : un colis du cargo retrouvé, un geyser qui lance le kart */
  private eastTick(player: Racer) {
    if (!this.eastCoast.on || this.race || this.challengeMarks !== null) {
      return;
    }
    this.eastCoast.geysersThrow(player);
    const { round, geysers } = this.eastCoast;
    const begins = geysers.begins(player.x, player.y);
    if (begins) {
      this.playGame(`noire-${begins}`, geysers.share);
    }
    if (round.tick(player) < 0) {
      return;
    }
    this.notices.push({
      kind: "hint",
      eyebrow: this.i18n.t("hud.cargo.eyebrow"),
      name: this.i18n.t("hud.cargo.parcel", {
        done: round.count,
        all: round.done.length,
      }),
      waiting: this.i18n.t("hud.cargo.eyebrow"),
    });
    this.playGame(round.complete ? "course-public" : "course-porte");
    if (round.complete && this.climbFinds.claim(CARGO_PRIZE.id)) {
      this.onClimbTreasure?.(
        this.i18n.language() === "en" ? CARGO_PRIZE.nameEn : CARGO_PRIZE.name,
        CARGO_PRIZE.coins
      );
    }
  }

  /** Le coffre d'une langue de glace, de l'aiguille du canyon, de l'îlot du Héron, du Disque du Soleil, de l'Orgue noir : une seule fois */
  private frostTreasure(player: Racer) {
    const found = player.airborne
      ? null
      : (frostTreasureAt(player.x, player.y, player.h) ??
        canyonChestAt(player.x, player.y, player.h) ??
        brumevaseChestAt(player.x, player.y, player.h) ??
        ixcaluneChestAt(player.x, player.y, player.h) ??
        blackChestAt(player.x, player.y, player.h));
    if (found && this.climbFinds.claim(found.id)) {
      if (!this.silent) {
        this.audio.synth((ctx, out) => playIsletSound(ctx, out, "chest"));
      }
      this.onClimbTreasure?.(found.name, found.coins);
    }
  }

  /** The amphibious kart tried from the console (hubDebug.amphibie) */
  private debugFloats = false;
  /** Its floats as shown (0 folded … 1 inflated) */
  private floatShown = 0;

  private readonly installFloats = addHubDebug("amphibie", (on = true) => {
    this.debugFloats = on;
    return on ? "kart amphibie : essai" : "kart amphibie : selon la partie";
  });

  /** The boss's arena under water (its flood, over the arena's floor), null: dry */
  private arenaWater: {
    arena: BossArena;
    flood: SwampFlood;
    floor: number;
  } | null = null;

  /**
   * Bourbeux's last phase: his arena fills, the kart lent the floats for the fight
   * (abilities.ts: taken back with the race); the terrain reads the water's surface
   */
  private floodArena(race: HubRace) {
    const foe = race instanceof HubBossFight ? race.foe : null;
    const flood =
      foe instanceof Bourbeux && foe.flood.level > 0 ? foe.flood : null;
    if (!flood || !(race instanceof HubBossFight)) {
      this.drainArena();
      return;
    }
    if (this.arenaWater?.flood === flood) {
      return;
    }
    const { arena } = race;
    const floor = this.island.heightAt(arena.x, arena.y);
    const reach = arena.radius + 25;
    this.arenaWater = { arena, flood, floor };
    this.abilities.set.lent.add("amphibie");
    this.terrain.flood = (x, y) =>
      Math.hypot(x - arena.x, y - arena.y) > reach
        ? Number.NaN
        : floor + flood.rise(x, y);
  }

  /** Up to where the eagle's rocks are drawn near (px) */
  private aerieReach = 0;

  /**
   * The eagle's rocks, perches and spire put in its arena (its ground, its marked wall,
   * its drawing), for good: the island's, or the debug's where it is tried
   */
  private raiseAerie(arena: BossArena, scene: Scene, farScene: Scene) {
    const aerie = aerieOf(arena, (x, y) => this.island.heightAt(x, y));
    arena.aerie = aerie;
    this.kartClimb.setArena([aerie.wall], aerieCrags(aerie));
    this.aerieView?.dispose();
    this.aerieView = new AerieView(scene, farScene, this.aerieReach, aerie);
  }

  /** The eagle's last phase, the carp's waterfall: the claws lent for the fight (taken back with the race) */
  private lendClaws(race: HubRace) {
    const foe = race instanceof HubBossFight ? race.foe : null;
    if (!(foe instanceof Aigle || foe instanceof Carpe)) {
      return;
    }
    if (foe.lendsClaws) {
      this.abilities.set.lent.add("grimpeur");
    } else {
      this.abilities.set.lent.delete("grimpeur");
    }
  }

  /** Sur la grille, en mer : personne ne conduit encore, mais les vagues les portent */
  private floatGrid(race: HubRace, now: number) {
    if (!this.waveView || race.started(now)) {
      return;
    }
    for (const racer of race.racers) {
      racer.prevH = racer.h;
      racer.h = this.racerService.heightAt(racer.x, racer.y);
    }
  }

  /** La course des vagues : ses bouées, sa coque (null : une autre course, ou aucune) */
  private waveView: WaveRaceView | null = null;
  /** L'horloge des vagues mise à celle de la course (en ligne : la même pour tous) */
  private wavesTimed = false;

  private startWaves(race: HubRace, scene: Scene) {
    const { waves, racingLine } = race.course;
    if (!waves) {
      return;
    }
    race.waves = new WaveBuoys(
      waves,
      racingLine.points,
      (racer, good, power) => {
        if (racer !== this.player || this.silent) {
          return;
        }
        if (good) {
          this.playGame("course-porte", 1, 0.95 + power * 0.03);
        } else {
          this.audio.synth((ctx, out) => playBuoySound(ctx, out, good, power));
        }
      }
    );
    this.waveView = new WaveRaceView(scene, waves, (x, y) =>
      this.rideSea(x, y, SEA_LEVEL)
    );
    this.wavesTimed = false;
    this.wind.force = seaState(0);
    if (this.terrain?.islets) {
      this.terrain.islets.walls = (x, y) => inWreck(waves.wreck, x, y);
    }
  }

  private renderWaves(race: HubRace, now: number) {
    if (!this.waveView) {
      return;
    }
    if (!this.wavesTimed && !race.waiting) {
      this.wavesTimed = true;
      this.water?.setTime(WAVES_CLOCK + (now - race.startTime) / 1000);
    }
    this.wind.force = seaState(
      race.waiting ? 0 : Math.max(0, now - race.startTime) / 1000
    );
    this.waveView.render(
      race.result ? null : (race.waves?.next(this.player) ?? null),
      now
    );
  }

  private endWaves(race: HubRace | null) {
    if (!this.waveView) {
      return;
    }
    race?.waves?.release();
    this.waveView.dispose();
    this.waveView = null;
    this.wind.force = null;
    if (this.terrain?.islets) {
      this.terrain.islets.walls = null;
    }
  }

  private drainArena() {
    if (this.arenaWater) {
      this.arenaWater = null;
      if (this.terrain) {
        this.terrain.flood = null;
      }
    }
  }

  // ---- Le grand fond (deep/hub-deep.ts) : ses branchements ----

  private readonly deepSave = inject(DeepService);
  private deep: HubDeep | null = null;
  /** Le kart est au fond (les cartes, le HUD) */
  readonly inDeep = signal(false);
  /** La Ronde des perles en cours : son temps (s), les anneaux passés */
  readonly deepRound = signal<{ time: number; passed: number } | null>(null);
  private roundAt = 0;
  /** Sous l'eau : la profondeur et ses touches (null : hors de l'eau) */
  readonly diveHud = signal<DiveHud | null>(null);

  /** La hauteur de la route devant le kart, le bas de la jauge (la Cité engloutie) */
  private readonly cityAim = { h: 0, low: CITY_LOW };
  /** Au fond, d'où la course est partie : on y revient (null : de l'île) */
  private deepReturn: { u: number; v: number; way: number; up: number } | null =
    null;

  /** Dix fois par seconde : l'eau où il plonge, ce que la manette y fait */
  private diveTick(player: Racer) {
    const fight = this.race instanceof HubBossFight ? this.race.deep : null;
    const water =
      fight ??
      (this.deep?.active ? this.deep.water : null) ??
      (this.sanctuary.swimming ? this.sanctuary.place.water : null);
    const city = this.race instanceof CityRace ? this.race : null;
    this.cityAim.h = city?.aim() ?? 0;
    this.controls.gamepad.diving = water !== null;
    if (this.ticks % 6 === 0 || !water) {
      this.diveHud.set(
        diveGauge(player, water, city ? this.cityAim : null, this.diveHud())
      );
    }
  }
  /** Le voile est bleu : on plonge, ou on remonte */
  readonly deepVeil = signal(false);
  /** Ce qui arrive au fond, à raconter (deep/deep-news.service.ts) */
  onDeepNews: ((news: DeepNews) => void) | null = null;
  /** La plongée essayée depuis la console (hubDebug.plongee) */
  private debugDive = false;
  /** On remonte : la mer autour du passage se charge, le voile levé */
  private rising = false;

  private readonly installDive = addHubDebug("plongee", (where = "coraux") =>
    this.debugDeep(String(where))
  );

  /** Au fond, à l'endroit demandé, sans la capacité ; « mer-… » : près des remous */
  private async debugDeep(where: string): Promise<string> {
    const { deep, player } = this;
    if (!deep || !player || this.race) {
      return "plongée : pas maintenant";
    }
    this.debugDive = true;
    const gate = deep.gates.find((one) => `mer-${one.id}` === where);
    if (gate) {
      await this.island?.ensureAround(gate.sea.x, gate.sea.y, 2200);
      this.leaveDeep({ x: gate.sea.x, y: gate.sea.y + 160 }, 180);
      return `plongée : en mer (${gate.sea.x}, ${gate.sea.y + 160}), les remous devant`;
    }
    if (where === "sortir") {
      this.leaveDeep();
      return "plongée : remonté";
    }
    const spot = HubDeep.spot(where);
    if (!spot) {
      return `endroits : ${HubDeep.places.join(", ")}, mer-coraux, mer-algues, mer-ruines, mer-epaves, sortir`;
    }
    deep.put(player, ...spot);
    this.enterDeep();
    return `plongée : ${where} (${Math.round(player.x)}, ${Math.round(player.y)}, ${Math.round(player.h)})`;
  }

  /** Le kart vient d'arriver au fond : ce qui restait de l'île se tait */
  private enterDeep() {
    this.treasures.leave();
    this.shrinking.reset(this.player);
    this.inDeep.set(true);
    this.carnet.clearToasts();
    this.carnet.mirror.set(false);
    this.dropFocus();
    this.waterNoise?.set(0);
    this.kartSounds.reset();
    this.racerService.cancelDrift(this.player);
    this.audio.setEngineDuck(DEEP_ENGINE);
    this.onPad = null;
    this.padEntered.set(null);
    this.hudAt = 0;
    this.resolution.settle();
  }

  /** De retour en mer, au milieu des remous (ou en `at`) ; rien s'il n'est pas au fond */
  private leaveDeep(at?: { x: number; y: number }, rotation?: number) {
    const { deep, player } = this;
    if (!deep || !player || (!deep.active && !at)) {
      // (aspiré par les remous : la descente s'arrête là)
      deep?.leave();
      return;
    }
    const { x, y } = at ?? deep.seaSpot;
    deep.leave();
    this.audio.setEngineDuck(1);
    this.inDeep.set(false);
    this.deepRound.set(null);
    player.x = player.prevX = x;
    player.y = player.prevY = y;
    player.rotation = rotation ?? player.rotation;
    player.prevRotation = player.heading = player.rotation;
    player.angle = MathUtils.degToRad(player.rotation);
    player.speed = 0;
    player.accelerationLevel = 0;
    player.fallStart = -1;
    this.shoreCarry = null;
    if (this.terrain) {
      this.terrain.inside = -1;
      this.terrain.attend(this.island.heightAt(x, y));
    }
    this.racerService.resetHeight(player);
    this.cameraGround = player.h;
    for (let k = 0; k < 40 && !this.chunks.ready(x, y); k++) {
      this.chunks.update(x, y, LOAD_BUILD_BUDGET);
    }
    this.props.update(x, y, true);
    this.weather?.snap();
    this.hudAt = 0;
    this.resolution.settle();
    this.kartSounds.reset();
  }

  /** Remonté par une colonne de bulles : la mer autour de son passage d'abord chargée */
  private async rise(gate: DeepGate) {
    const { player } = this;
    this.rising = true;
    try {
      await this.island?.ensureAround(gate.sea.x, gate.sea.y, 2200);
    } catch {
      // (la mer pas chargée, le réseau coupé : encore au fond, la colonne le reprend)
      return;
    } finally {
      this.rising = false;
    }
    if (this.running && this.player === player && this.deep?.active) {
      this.leaveDeep(undefined, gate.out);
    }
  }

  /** Un pas au fond, ou aspiré par les remous : vrai, l'île n'a rien à faire */
  private deepTick(now: number): boolean {
    const { deep, player } = this;
    if (!deep) {
      return false;
    }
    if (!deep.active) {
      const free = this.challengeMarks === null && !player.airborne;
      const may = this.debugDive || this.abilities.has("plongee");
      const sinking = deep.watch(player, may, free);
      if (deep.active) {
        this.enterDeep();
      }
      return sinking;
    }
    if (!this.rising) {
      const actions = this.controls.getAction();
      this.roamActions = actions;
      const gate = deep.step(player, actions);
      this.defineDriverPic(actions, now);
      if (gate) {
        void this.rise(gate);
      }
    }
    return true;
  }

  /** Le sol du fond sous un point de la scène (introShot) */
  private readonly deepFloor = (sx: number, sy: number) =>
    this.deep?.heightAt(sx, -sy) ?? Number.NaN;

  /** Une image au fond : seulement lui, le kart et les autres joueurs */
  private renderDeep(deep: HubDeep, alpha: number, delta: number, now: number) {
    const { player, camera, renderer } = this;
    const live = this.paused ? 0 : delta;
    const dt = Math.min(0.1, live / 1000);
    this.frameDt = dt;
    this.clock.advance(this.multi.active() ? delta : live);
    const hour = this.skyHour();
    const sky = skyAt(hour, this.skyState);
    updateHubStyle(hour, this.settings.value.drawStyle);
    advanceHubTime(dt, hour);
    const mode = this.view();
    const first = mode === "first";
    const close = mode === "close";
    const eye = first ? this.kart3d.heightOver(player, EYE_SHARE) : null;
    const pose = deep.place(
      player,
      alpha,
      camera,
      this.lookTarget,
      {
        spriteBack: PLAYER_SPRITE_BACK,
        back: close ? CLOSE_BACK : CHASE_BACK - 2,
        height: close ? CLOSE_HEIGHT : CAMERA_HEIGHT,
        focus: CAMERA_FOCUS,
        eye: eye === null || Number.isNaN(eye) ? (first ? 6 : null) : eye,
        behind: this.controls.lookingBack,
      },
      dt
    );
    this.cameraYaw = Number.NaN;
    // (en course : les effets de vitesse, comme sur les autres circuits)
    const { race } = this;
    // (une coupe : son plan de caméra avant le décompte, ici aussi)
    const introLeft =
      race && race.introUntil >= 0 ? race.introUntil - this.raceClock(now) : 0;
    const design = player.design;
    if (race && design && introLeft > 0) {
      const kart = this.introKart;
      const at = design.obj.position;
      kart.x = at.x + PLAYER_SPRITE_BACK * Math.cos(pose.angle);
      kart.y = at.y + PLAYER_SPRITE_BACK * Math.sin(pose.angle);
      kart.z = at.z;
      kart.heading = pose.angle;
      introShot(
        INTRO_TIME - introLeft,
        kart,
        race.course.racingLine.points,
        this.deepFloor,
        camera.position,
        this.lookTarget
      );
      camera.lookAt(this.lookTarget);
    }
    const { speedFx } = this;
    const settings = this.settings.value;
    if (race) {
      speedFx.update(player, live);
    }
    this.cameraFov(
      first ? "first" : close ? "close" : "chase",
      race && settings.speedEffect ? speedFx.fov : 0
    );
    this.speedLines?.draw(
      race && settings.speedLines ? speedFx.lines : 0,
      speedFx.tint,
      race ? live : 0
    );
    this.kart3d.hidden = first && introLeft <= 0;
    this.floatShown = 0;
    player.design.plane.rotation.y = MathUtils.degToRad(
      player.rotation - (this.controls.lookingBack ? 0 : 180)
    );
    player.design.plane.rotation.z = 0;
    this.kart3d.update(
      player,
      dt,
      pose.angle,
      PLAYER_SPRITE_BACK,
      this.viewTurn - this.lean * LEAN_ANGLE * 0.8,
      this.lean,
      {
        drift: 0,
        fire: 0,
        fx: this.driftFx,
        flip: race ? flipPose(player, this.raceClock(now)).angle : 0,
        lift: 0,
        arm: 0,
        float: 0,
        pitch: pose.pitch,
        roll: pose.roll,
      }
    );
    deep.render(player, camera.position, dt, HubDeep.dayOf(sky));
    deep.tint(sky);
    setHubLight(sky);
    this.kartLights?.update(player.design.obj.position);
    this.updateVeil();
    this.publishKart(now);
    this.renderRemotes(now);
    this.renderRace(alpha, now);
    renderer.setRenderTarget(null);
    const counts = renderer.info.render;
    const calls = counts.drawCalls;
    const triangles = counts.triangles;
    const start = performance.now();
    const draw = () => {
      renderer.clear();
      renderer.render(this.scene, camera);
    };
    if (this.motionBlur) {
      this.motionBlur.setOutline(
        this.outlinesOn(),
        camera,
        0,
        (this.scene.fog as Fog).far
      );
      this.motionBlur.render(renderer, 0, draw, 0);
    } else {
      draw();
    }
    this.perf.frame(
      renderer,
      performance.now() - start,
      counts.drawCalls - calls,
      counts.triangles - triangles
    );
    const { x, y } = player;
    this.aimTalk(x, y);
    if (now - this.roundAt > 100) {
      this.roundAt = now;
      const { running, time, next } = deep.round;
      if (running || this.deepRound()) {
        this.deepRound.set(running ? { time, passed: next - 1 } : null);
      }
    }
    if (!this.silent) {
      this.audio.stopSound(SoundKey.drift);
      this.audio.updateEngine(player, performance.now(), race?.racers ?? []);
      this.audio.updateLoops(
        itemLoopsHeard(this.powers?.soundLoops(now) ?? [], player)
      );
      const at = deep.where(player);
      this.audio.updateAmbience(deepLoops(at.u, at.v, player.h));
    }
    this.music.hush();
    if (now - this.hudAt > 250) {
      this.hudAt = now;
      this.steles.observe(deep.seaSpot.x, deep.seaSpot.y, "off");
      const watched = this.compileWatch.read();
      this.hud.update((hud) => ({
        ...hud,
        // (devant l'arche de la Cité engloutie : sa course, ici aussi)
        site: this.deepSite(deep),
        biome: deepZoneName(
          deep.where(player).zone,
          this.i18n.language() === "en"
        ),
        // (le temps qu'il fait ne descend pas jusque-là)
        weather: "",
        fps: Math.round(this.fps),
        compiles: watched.sync,
        hitches: watched.hitches,
        quality: this.qualityNow(),
        perfLog: perfLog(watched),
        clock: formatHour(hour),
        x: Math.round(x),
        y: Math.round(y),
      }));
    }
  }

  /** Le fond préparé d'un trait, sans figer l'image : la course y commence */
  private async readyDeep(deep: HubDeep) {
    while (this.running && !deep.prepare(READY_BUDGET)) {
      await new Promise((resolve) => setTimeout(resolve));
    }
  }

  /** Où il est au fond, pour l'y remettre après une course (null : pas au fond) */
  private diveBack(player: Racer): HubService["deepReturn"] {
    const { deep } = this;
    if (!deep?.active) {
      return null;
    }
    const { u, v } = deep.where(player);
    return {
      u,
      v,
      way: player.rotation,
      up: Math.max(14, player.h - deep.heightAt(player.x, player.y)),
    };
  }

  /** Le kart plonge à sa place sur la grille de la Cité engloutie, l'île cachée */
  private diveToCity(
    deep: HubDeep,
    player: Racer,
    place: { x: number; y: number },
    course: HubRaceCourse
  ) {
    this.deepReturn = this.diveBack(player);
    const start = course.heights?.at(-1) ?? player.h;
    deep.put(
      player,
      place.x - DEEP_ORIGIN.x,
      place.y - DEEP_ORIGIN.y,
      course.start.direction,
      start - deep.heightAt(place.x, place.y)
    );
    this.enterDeep();
  }

  /** La Cité engloutie courue : l'eau du fond, les touches et les sons de l'île */
  private cityRace(
    deep: HubDeep,
    course: HubRaceCourse,
    rules: Rules,
    racers: Racer[],
    now: number
  ): CityRace {
    const karts = new CityKarts(course, deep.water, (racer, event) => {
      if (racer === this.player && event === "bump" && this.kartSounds.hit()) {
        this.playGame("fond-choc");
      }
    });
    karts.onRing = (racer) => {
      if (racer === this.player) {
        this.playGame("kart-anneau");
      }
    };
    const host = this.raceHost();
    return new CityRace(
      course,
      rules,
      racers,
      cityHost(course, karts, deep.water, {
        playerActions: host.playerActions,
        playerAim: host.playerAim,
        startThrottle: host.startThrottle,
        setBonus: host.setBonus,
        cancelDrift: host.cancelDrift,
        honk: host.honk,
        bumped: host.bumped,
        stalled: host.stalled,
        carried: (racer) => {
          if (racer === this.player) {
            this.playGame("fond-sort", 0.7);
          }
        },
      }),
      now,
      karts
    );
  }

  /** Au fond, le lieu où l'on est : l'arche du départ de la Cité engloutie */
  private deepSite(deep: HubDeep): IslandSite | null {
    const at = this.race ? null : deep.where(this.player);
    return at && atCityStart(at.u, at.v)
      ? (this.island?.info.sites.find((site) => site.id === CITY_RACE) ?? null)
      : null;
  }

  /** Les plans des lieux couverts (interiors/interior-plan.ts), faits à la demande */
  private interiors: { island: Island; plans: Interiors } | null = null;

  /** Le plan du lieu couvert où est le kart, pour la minimap ; null : dehors */
  interior(): InteriorPlan | null {
    const { island, player } = this;
    if (!island || !player || island.info.id !== "island1") {
      return null;
    }
    if (this.interiors?.island !== island) {
      const { station, mothership, tunnels, halls } = island.info;
      const floor = (x: number, y: number, level: number) =>
        this.terrain?.platforms?.floor(x, y, level) ?? null;
      this.interiors = {
        island,
        plans: new Interiors({
          tunnels: tunnels ?? [],
          halls: halls ?? [],
          ground: island,
          volumes: [
            ...(station
              ? [
                  {
                    id: "station",
                    box: station.box,
                    low: station.z,
                    high: station.volume[1],
                    floor,
                    exits: [
                      { x: station.teleporter[0], y: station.teleporter[1] },
                    ],
                  },
                ]
              : []),
            ...(mothership
              ? [
                  {
                    id: "vaisseau",
                    box: mothership.box,
                    low: mothership.z,
                    high: mothership.z + 400,
                    floor,
                    exits: [{ x: mothership.iris[0], y: mothership.iris[1] }],
                  },
                ]
              : []),
          ],
        }),
      };
    }
    return this.interiors.plans.at(player.x, player.y, player.h);
  }

  /** Le kart au fond, pour les cartes ; null : il est sur l'île */
  deepSpot(): { u: number; v: number; rotation: number } | null {
    const { deep, player } = this;
    return deep?.active && player
      ? { ...deep.where(player), rotation: player.rotation }
      : null;
  }

  /** Les hauteurs du fond, pour dessiner sa carte (deep/deep-map.ts) */
  deepGround() {
    return this.deep?.view.ground ?? null;
  }

  /**
   * The kart floats on the water: the ability won, in a free ride (not in a
   * challenge: no short cut over a lake, the records kept fair)
   */
  private mayFloat(): boolean {
    return (
      this.challengeMarks === null &&
      // (un combat rejoué : en pleine mer le temps qu'il se prépare)
      (this.raceStarting ||
        this.debugFloats ||
        this.debugDive ||
        this.abilities.has("amphibie") ||
        this.abilities.has("plongee"))
    );
  }

  /** The glider (progression/glider.ts): its sail, its winds, tried from the console */
  readonly aloft = new HubAloft({
    save: inject(AloftService),
    award: (name, coins) => this.onClimbTreasure?.(name, coins),
    say: (key, values) =>
      this.notices.push({
        kind: "hint",
        eyebrow: this.i18n.t("hud.sky.eyebrow"),
        name: this.i18n.t(key, values),
        waiting: this.i18n.t("hud.sky.eyebrow"),
      }),
    sound: (id) => {
      if (id === "chest" && !this.silent) {
        this.audio.synth((ctx, out) => playIsletSound(ctx, out, "chest"));
      } else if (id !== "chest") {
        this.playGame(id === "ring" ? "kart-anneau" : "course-victoire");
      }
    },
  });
  private readonly glider = new Glider(this.aloft.drafts, [SANCTUARY_DRAFT]);
  private debugGlider = false;

  /** The sky's islands, a free ride's step (aloft/hub-aloft.ts) */
  private aloftTick(player: Racer, now: number) {
    const boosted =
      this.aloft.shown &&
      this.aloft.tick(player, {
        held: !!this.roamActions?.[MoveAction.jump],
        fly: this.mayGlide(),
        free: this.challengeMarks === null,
        now,
      });
    if (boosted) {
      player.accelerationLevel = Math.max(
        player.accelerationLevel,
        glideTop(this.drivers.getCarMaxSpeed(player), player.difficulty)
      );
    }
  }

  private readonly installAloft = addHubDebug("ciel", async (where = "") => {
    const spot = HubAloft.spots()[where];
    if (!spot) {
      return `ciel : ${Object.keys(HubAloft.spots()).join(", ")}`;
    }
    this.debugGlider = true;
    const placed = await this.placeApart(...spot);
    return placed
      ? `ciel : ${where} (${Math.round(placed.x)}, ${Math.round(placed.y)}, ${Math.round(this.player?.h ?? 0)}), planeur prêté`
      : "ciel : téléportation refusée";
  });

  /** Les Jardins suspendus, la région céleste (sky-garden/hub-sky-garden.ts) */
  readonly skyGarden = new HubSkyGarden(
    {
      save: inject(SkyGardenService),
      award: (name, coins) => this.onClimbTreasure?.(name, coins),
      say: (key, values) =>
        this.notices.push({
          kind: "hint",
          eyebrow: this.i18n.t("hud.garden.eyebrow"),
          name: this.i18n.t(key, values),
          waiting: this.i18n.t("hud.garden.eyebrow"),
        }),
      sound: (id) => {
        if (id === "chest" && !this.silent) {
          this.audio.synth((ctx, out) => playIsletSound(ctx, out, "chest"));
        } else if (id !== "chest") {
          this.playGame(id === "ring" ? "kart-anneau" : "course-victoire");
        }
      },
      has: (id) => this.hasPower(id),
      english: () => this.i18n.language() === "en",
    },
    (npc) => this.questLines?.(npc) ?? null
  );

  /** `hubDebug.jardins("seuil")` : sur une des îles de la région céleste, planeur prêté */
  private readonly installJardins = addHubDebug("jardins", async (id = "") => {
    const spot = HubSkyGarden.spots()[id];
    if (!spot) {
      return `jardins : ${Object.keys(HubSkyGarden.spots()).join(", ")}`;
    }
    this.debugGlider = true;
    const placed = await this.placeApart(...spot);
    return placed
      ? `jardins : ${id} (${Math.round(placed.x)}, ${Math.round(placed.y)}, ${Math.round(this.player?.h ?? 0)}), planeur prêté`
      : "jardins : téléportation refusée";
  });

  /** `hubDebug.navette()` : au pied du ponton de la navette, tourné vers la mer */
  private readonly installNavette = addHubDebug("navette", async () => {
    const { x, y } = landing("home");
    return (await this.teleport(x, y, 0, true))
      ? "Au ponton de la navette"
      : "Pas possible ici (une course en cours ?)";
  });

  /** `hubDebug.lieu("canyon")` : au bord d'un lieu, les capacités qu'il demande prêtées */
  private readonly installLieu = addHubDebug("lieu", async (id = "") => {
    const place = LONE_PLACES[id];
    if (!place) {
      return `lieux : ${Object.keys(LONE_PLACES).join(", ")}`;
    }
    this.debugGlider ||= !!place.glide;
    this.debugClimb = true;
    this.debugDive ||= !!place.dive;
    const done = await this.placeApart(...place.at);
    return done
      ? `${place.name} (${Math.round(done.x)}, ${Math.round(done.y)}), ${place.lent}`
      : "Pas possible ici (une course en cours ?)";
  });

  private readonly installGlider = addHubDebug(
    "planeur",
    async (where?: string | boolean) => {
      this.debugGlider = where !== false;
      const spots: Record<string, [number, number, number]> = {
        // (at the gorge's rim, facing the updraft; at its foot)
        falaise: [25_440, 19_900, 24],
        courant: [25_660, 20_400, 220],
      };
      const spot = typeof where === "string" ? spots[where] : undefined;
      if (spot) {
        await this.teleport(...spot, true);
      }
      return this.debugGlider
        ? `planeur : essai (touche de saut gardée en l'air) ; lieux : ${Object.keys(spots).join(", ")}`
        : "planeur : selon la partie";
    }
  );

  /**
   * The sail may open: the ability won, in a free ride (not in a challenge: no short
   * cut, the records kept fair), or lent by the race's course
   */
  private mayGlide(): boolean {
    if (this.race) {
      return this.abilities.set.lent.has("planeur");
    }
    if (this.guide.tour.sailing) {
      return true;
    }
    if (
      !this.skyGarden.allows("planeur") ||
      this.meteorite.gravity.on ||
      this.meteorite.geyser.phase === "rising"
    ) {
      return false;
    }
    return (
      ((this.challengeMarks === null ||
        challengePowers(this.challengeMarks.challenge).includes("planeur")) &&
        (this.debugGlider || this.abilities.has("planeur"))) ||
      this.abilities.set.lent.has("planeur")
    );
  }

  /** The player's sail this tick, before its height (its fall's speed: the sail's) */
  private glide(player: Racer) {
    const actions = this.race ? this.raceInput : this.roamActions;
    // (la voile prêtée reste ouverte seule ; repliée contre un mur, elle se rouvre)
    const lent =
      this.guide.tour.sailing &&
      (player.glideVz !== null || this.ticks % 20 > 0);
    const event = this.glider.tick(player, {
      held: !!actions?.[MoveAction.jump] || lent,
      // (the gas held too: both pedals; on a touch screen, always so with the jump held)
      dive:
        !!actions?.[MoveAction.go_backward] ||
        !!actions?.[MoveAction.brake_turn],
      may: this.mayGlide(),
      ground: this.terrain?.heightAt(player.x, player.y) ?? 0,
      gas: !!actions?.[MoveAction.go_forward],
      through: !!this.race || this.aloft.race.running,
    });
    if (event) {
      const balloon = lent && this.guide === this.balloons;
      this.playGame(
        balloon && event === "opened" ? "ballon-voile" : GLIDE_SOUNDS[event]
      );
    }
    if (this.glider.hovering) {
      this.aloft.hover();
    }
    if (this.terrain) {
      this.terrain.gliding = !this.race && player.glideVz !== null;
    }
    if (player.glideVz === null) {
      return;
    }
    // (the jump held, the wheel turned: a drift on the ground, never in the air)
    this.racerService.cancelDrift(player);
    player.accelerationLevel = this.glider.level(
      player.accelerationLevel,
      this.drivers.getCarMaxSpeed(player),
      // (in a race: its class's own pace, as the others)
      this.race ? Difficulty.cc100 : player.difficulty
    );
    // (an updraft carrying it brings it back to its middle: progression/glider.ts)
    const x = player.x + this.glider.pull.x;
    const y = player.y + this.glider.pull.y;
    if (!this.racerService.blocked(player, x, y)) {
      player.x = x;
      player.y = y;
    }
  }

  /** Its sail folded at once, without a sound */
  private foldSail(player: Racer | null) {
    this.meteorite.geyser.stop(player);
    this.kartSky.reset(player);
    if (player) {
      this.glider.reset(player);
    }
    if (this.terrain) {
      this.terrain.gliding = false;
    }
  }

  /** Taken elsewhere (a travel, a race, a fall): off its wall, its sail folded */
  private letGo(player: Racer | null) {
    this.leaveCoaster();
    this.leaveTour();
    this.foldSail(player);
    this.shrinking.reset(player);
    this.kartClimb.reset();
    this.studs.reset();
    this.obsidian.leave(this.terrain);
    // (the Dragon's Descent on: over, nothing to tell; the village's round too)
    this.aloft.stop();
    this.skyGarden.stop();
    this.tiny.stop();
    this.sanctuary.stop();
  }

  /** The sea's surface, its waves, for the floating karts (RacerService.ride) */
  private readonly rideSea = (x: number, y: number, ground: number): number => {
    const { water, terrain } = this;
    // (the Kraken's own sea: boss/kraken-sea.ts)
    const own = terrain?.floodSea ? terrain.flood?.(x, y) : undefined;
    if (own !== undefined && !Number.isNaN(own)) {
      return own;
    }
    return water && terrain?.isSea(x, y) ? water.rideHeight(x, y) : ground;
  };

  /** The same at a world point (y north), for the wake left behind it */
  private readonly wakeOnSea = (x: number, y: number, z: number): number => {
    // (a flooded arena's facets: the wake a little over them)
    const flood = this.terrain?.flood?.(x, -y) ?? Number.NaN;
    return flood > z - 3 ? flood + 0.6 : this.rideSea(x, -y, z);
  };

  /** Son nez levé par ce qui pèse à l'arrière, tel qu'on le voit (rad) */
  private rear = 0;
  /** The kart's tilt on the ground and the waves as shown */
  private readonly tilt: Tilt = { pitch: 0, roll: 0 };
  /** The same, the other karts of a race */
  private readonly raceTilts = new WeakMap<Racer, Tilt>();

  /**
   * On the waves and on the ground: tilted along their slope; in the air, its nose
   * along its flight. Smoothed; level where something else lays it (a wall climbed,
   * the dragon's rails, its sail)
   */
  private tiltPlayer(
    player: Racer,
    x: number,
    y: number,
    ground: number,
    rotation: number,
    atSea: boolean,
    delta: number
  ) {
    let pitch = 0;
    let roll = 0;
    const fight = this.bossFight();
    if (fight?.deep) {
      // (under the sea: its nose its way, leaning in the bends)
      pitch = divePitch(fight.motion);
      roll = diveRoll(fight.motion);
    } else if (this.kermesse.coaster.on) {
      // (la voie le tient : pas de retard)
      const { tilt } = this.kermesse.coaster;
      this.tilt.pitch = tilt.pitch;
      this.tilt.roll = tilt.roll;
      return;
    } else if (this.guide.tour.aboard) {
      const { tilt } = this.guide.tour;
      this.tilt.pitch = tilt.pitch;
      this.tilt.roll = tilt.roll;
      return;
    } else if (this.sanctuary.swimming) {
      pitch = divePitch(this.sanctuary.place.motion);
      roll = diveRoll(this.sanctuary.place.motion);
    } else if (player.floats && atSea) {
      if (player.airborne) {
        pitch = waveTilt(player.vz / Math.max(0.5, Math.abs(player.speed)));
      } else {
        const angle = degToRad(player.rotation);
        // (map: ahead (sin, cos), its left (cos, -sin))
        const ax = Math.sin(angle);
        const ay = Math.cos(angle);
        const at = (along: number, left: number) =>
          this.racerService.heightAt(
            x + ax * along + ay * left,
            y + ay * along - ax * left
          );
        pitch = waveTilt((at(4, 0) - at(-4, 0)) / 8);
        roll = waveTilt((at(0, 3) - at(0, -3)) / 6);
      }
    } else if (
      !atSea &&
      !this.dragonView &&
      !this.kartClimb.on &&
      player.glideVz === null &&
      !this.features?.flying(player)
    ) {
      ({ pitch, roll } = this.landTilt(player, x, y, ground, rotation));
    }
    easeTilt(this.tilt, { pitch, roll }, delta);
  }

  /** A kart's tilt on land, `ground` its height: the slope's, its flight's in the air */
  private landTilt(
    racer: Racer,
    x: number,
    y: number,
    ground: number,
    rotation: number
  ): Tilt {
    if (this.features?.antiGravity()?.onWall(x, y, ground)) {
      return LEVEL;
    }
    return racer.airborne
      ? { pitch: flightPitch(racer.vz, racer.speed), roll: 0 }
      : groundTilt(this.terrain, x, y, ground, rotation);
  }

  /** Out at sea near the map's edge: the current brings the kart back to the island */
  private seaDrift(player: Racer) {
    const info = this.island?.info;
    // (under its sail: the same wind)
    if (
      !info ||
      (player.glideVz === null && !this.racerService.afloat(player))
    ) {
      return;
    }
    const current = seaCurrent(
      player.x,
      player.y,
      info.cols * info.cell,
      info.rows * info.cell
    );
    if (current.x === 0 && current.y === 0) {
      return;
    }
    const top = this.drivers.getCarMaxSpeed(player) / player.difficulty;
    const x = player.x + current.x * top;
    const y = player.y + current.y * top;
    if (!this.racerService.blocked(player, x, y)) {
      player.x = x;
      player.y = y;
    }
  }

  /**
   * Through the shallows: the depth under the kart (it sinks to it as it is drawn),
   * droplets thrown up as it goes in and while it drives on
   */
  private wading(player: Racer) {
    const depth = player.airborne
      ? 0
      : (this.terrain?.waterDepth(player.x, player.y) ?? 0);
    const entered = depth > 0 && this.wade === 0;
    this.wade = depth;
    const volume = waterNoiseVolume(depth, player.speed);
    if (volume > 0 && !this.waterNoise) {
      this.waterNoise = this.audio.synthLoop(playWaterNoise);
    }
    this.waterNoise?.set(volume);
    this.wake?.tick(
      player.x,
      player.y,
      depth > 0 ? (this.terrain?.heightAt(player.x, player.y) ?? 0) : 0,
      player.angle,
      player.speed,
      depth,
      entered
    );
  }

  /**
   * The kart in the shallows as drawn: its sprite cut at the water's surface
   * (`ground` there), the spray around it and its wake
   */
  private showWading(x: number, y: number, ground: number, delta: number) {
    const line = this.wadeLine;
    if (line) {
      if (this.wade > 0 || this.sink > 0.05) {
        line.line.value = ground;
        const m = this.camera.projectionMatrix.elements;
        line.proj.value.set(m[10], m[14]);
        line.time.value = performance.now() / 1000;
      } else {
        dryLine(line);
      }
    }
    this.wake?.update(
      Math.min(0.1, delta / 1000),
      x,
      -y,
      ground,
      this.wade,
      this.player.floats ? this.wakeOnSea : null
    );
  }

  /**
   * The platforms' effects on the kart (hub-platforms.ts), `before` the one it stood
   * on a tick ago: driven onto a boosting one, its boost; taken off from a launching
   * one by its lip, its vertical speed (a super jump, whatever the engine class)
   */
  private onPlatform(player: Racer, before: number) {
    const terrain = this.terrain;
    const platforms = terrain?.platforms;
    if (!terrain || !platforms) {
      return;
    }
    const on = platforms.strip(terrain.platform);
    if (on?.boost && terrain.platform !== before && !player.airborne) {
      this.racerService.setBonus(player, on.boost[0], on.boost[1]);
      this.playGame("kart-plaque");
    }
    const left = platforms.strip(before);
    if (
      left?.launch &&
      player.airborne &&
      player.airTicks === 0 &&
      platforms.leftByEnd(before, player.x, player.y)
    ) {
      player.vz = left.launch;
    }
  }

  private updateHeight(racer: Racer, now: number) {
    this.terrain?.attend(racer.h);
    // (on a marked wall: its height is its climb's)
    if (racer === this.player && this.kartClimb.on) {
      return;
    }
    if (racer === this.player && !this.soar(racer)) {
      this.glide(racer);
    } else if (racer === this.player && this.terrain) {
      this.terrain.gliding = true;
    }
    if (racer === this.player) {
      this.meteorite.lift(racer);
      if (this.balloons.lift(racer, this.mayHotAir(racer))) {
        this.playGame("ballon-rebond", 1, 0.94 + Math.random() * 0.12);
      }
    }
    const fell = racer.airborne ? racer.vz : 0;
    const event = this.racerService.updateHeight(racer);
    if (event === "takeOff") {
      if (racer.jumpStart >= 0 && now - racer.jumpStart < TRICK_WINDOW) {
        this.startTrick(racer);
      }
    } else if (event === "landing") {
      if (racer.trick && racer.airTicks >= TRICK_MIN_AIR_TICKS) {
        // (la réception s'entend : kart-sounds.ts)
        this.racerService.setBonus(racer, TRICK_BOOST.boost, TRICK_BOOST.time);
      }
      racer.trick = false;
    }
    if (event === "landing" && racer === this.player) {
      this.landSeries(racer);
    }
    this.figureTick(racer, event === "landing", now);
    this.isletBounce(racer);
    this.capBounce(racer, fell);
    this.throughRings(racer, now);
    if (
      this.shipPads?.tick(racer) ||
      this.stationPads?.tick(racer) ||
      this.treatPads?.tick(racer) ||
      this.builtPads?.tick(racer)
    ) {
      this.padBoost(racer);
    }
    this.pickCoins(racer, now);
    this.pickTrail(racer, now);
  }

  /** Les pièces des bosses : en balade, ni course ni défi */
  private trailOpen(): boolean {
    return this.race === null && this.challengeMarks === null;
  }

  private pickTrail(racer: Racer, now: number) {
    const { trail } = this;
    if (!trail || racer !== this.player || !this.trailOpen()) {
      return;
    }
    const event = trail.tick(racer, now);
    if (!event) {
      return;
    }
    this.playGame("course-piece", 0.8, 1 + trail.streak * 0.07);
    this.onTrailCoin?.(event === "series" ? 1 + SERIES_BONUS : 1);
    if (event === "series") {
      this.trailTurbo = true;
      if (!racer.airborne) {
        this.landSeries(racer);
      }
    }
  }

  /** Retombé après une série complète : son turbo */
  private landSeries(racer: Racer) {
    if (!this.trailTurbo) {
      return;
    }
    this.trailTurbo = false;
    if (racer.bonus < SERIES_BOOST.boost) {
      this.racerService.setBonus(racer, SERIES_BOOST.boost, SERIES_BOOST.time);
    }
    this.speedFx.trigger("drift1");
    this.playGame("kart-mini-turbo", 0.8);
  }

  private readonly installBosse = addHubDebug("bosse", async (n = 1) => {
    const hop = TRAIL_HOPS[Number(n) - 1];
    if (!hop) {
      return `bosses de la route : de 1 à ${TRAIL_HOPS.length}`;
    }
    const a = (hop[2] * Math.PI) / 180;
    await this.teleport(hop[0] - Math.cos(a) * 260, hop[1] - Math.sin(a) * 260);
    if (this.player) {
      this.player.rotation = (90 - hop[2] + 360) % 360;
    }
    return `bosse ${n} : tout droit, sur le côté marqué de chevrons`;
  });

  /** Une pièce de la course ou du défi : de l'argent, et un mini boost qui ne se cumule jamais */
  private pickCoins(racer: Racer, now: number) {
    const { race } = this;
    const coins = race ? this.coins : this.courseCoins;
    if (!coins || racer !== this.player || (race && this.raceResult())) {
      return;
    }
    if (racer.fallStart >= 0 || !coins.tick(racer, now)) {
      return;
    }
    if (race) {
      race.coins = coins.taken;
    }
    // (un turbo plus fort court déjà : gardé)
    if (racer.bonus <= COIN_BOOST.boost) {
      this.racerService.setBonus(
        racer,
        COIN_BOOST.boost,
        COIN_BOOST.time,
        true
      );
    }
    this.playGame("course-piece", 0.8, 1 + Math.min(5, coins.streak) * 0.07);
  }

  /** On one of the atoll's mushrooms: thrown up, never left at a stand on it */
  private isletBounce(racer: Racer) {
    const launch = racer.airborne
      ? 0
      : (this.terrain?.islets?.launchAt(
          racer.x,
          racer.y,
          racer.h,
          Math.max(racer.speed, 0.8)
        ) ?? 0);
    if (!launch) {
      return;
    }
    racer.airborne = true;
    racer.airTicks = 0;
    racer.vz = launch;
    racer.accelerationLevel = Math.max(
      racer.accelerationLevel,
      this.drivers.getCarMaxSpeed(racer) * 0.6
    );
    this.isletsView?.bounced(racer.x, racer.y);
    if (racer === this.player && !this.silent) {
      this.audio.synth((ctx, out) => playIsletSound(ctx, out, "bounce"));
    }
  }

  /**
   * Down onto a cap of the mushroom forest, in a free ride (progression/cap-bounce.ts):
   * thrown up again. `fell`: its vertical speed before this step
   */
  private capBounce(racer: Racer, fell: number) {
    const { island } = this;
    if (
      fell >= 0 ||
      !island ||
      racer !== this.player ||
      this.race ||
      this.challengeMarks !== null
    ) {
      return;
    }
    for (const [name, shape] of Object.entries(BOUNCY_CAPS)) {
      const type = island.info.propTypes.indexOf(name);
      const near = island.propsNear(type, null, racer.x, racer.y, CAP_REACH);
      for (const prop of near) {
        const rise = capTop(shape, prop, racer.x, racer.y);
        if (Number.isNaN(rise)) {
          continue;
        }
        const top = island.heightAt(prop.x, prop.y) + rise;
        const launch = capLaunch(shape, racer, top, fell);
        if (launch === 0) {
          continue;
        }
        this.foldSail(racer);
        racer.airborne = true;
        racer.airTicks = 0;
        racer.h = top;
        racer.vz = launch;
        // (no engine in the air: thrown ahead, never bouncing on the spot for good)
        racer.accelerationLevel = Math.max(
          racer.accelerationLevel,
          this.drivers.getCarMaxSpeed(racer) * 0.6
        );
        this.playGame("lieu-champignon");
        return;
      }
    }
  }

  /**
   * `hubDebug.chapeau(150)` : le kart lâché d'aussi haut (px) au-dessus d'un grand
   * champignon ; sans nombre : sa hauteur, son élan, où il est
   */
  private readonly installCap = addHubDebug(
    "chapeau",
    async (from?: number) => {
      const { player } = this;
      if (from !== undefined && player) {
        await this.teleport(12_848, 6408, 135, true);
        player.x = 12_854;
        player.y = 6408;
        player.h = player.prevH =
          this.island.heightAt(12_848, 6408) + 76 + from;
        player.airborne = true;
        player.vz = 0;
      }
      return player
        ? `${Math.round(player.x)}, ${Math.round(player.y)} · ${Math.round(player.h)} px · ${player.vz.toFixed(2)}${player.airborne ? " en l'air" : ""}`
        : "personne";
    }
  );

  /** The secret islets' finds, in a free ride: told once, their show each time */
  private isletFinds(player: Racer, now: number) {
    if (!this.terrain?.islets) {
      return;
    }
    const secret = secretAt(player.x, player.y, player.h, player.speed);
    if (secret === "oeil") {
      this.stillFrom ||= now;
      if (now - this.stillFrom < EYE_WAIT || this.isletsView?.awake) {
        return;
      }
    } else {
      this.stillFrom = 0;
    }
    if (!secret) {
      return;
    }
    const first = this.isletSecrets.find(secret);
    if (!first && secret !== "oeil") {
      return;
    }
    this.isletsView?.play(secret);
    if (!this.silent && secret !== "rebond") {
      const kind = (
        { oeil: "eye", coffre: "chest", lumiere: "light" } as const
      )[secret];
      this.audio.synth((ctx, out) => playIsletSound(ctx, out, kind));
    }
    if (first) {
      this.onIsletSecret?.(secret);
    }
  }

  /** A boost pad driven onto: at once its top speed, boosted (x1.5) */
  private padBoost(racer: Racer) {
    racer.accelerationLevel = Math.max(
      racer.accelerationLevel,
      this.drivers.getCarMaxSpeed(racer)
    );
    this.racerService.setBonus(racer, PAD_BOOST.boost, PAD_BOOST.time);
    if (racer === this.player) {
      this.playGame("kart-plaque");
    }
  }

  /**
   * Through a jump's ring (hub-rings.ts): a little boost, stronger with each ring
   * of the same flight (the stronger boost kept), a little lift; the player's speed
   * effects as a turbo's
   */
  private throughRings(racer: Racer, now: number) {
    const count = Math.max(
      this.rings?.tick(racer, now) ?? 0,
      this.stationRings?.tick(racer, now) ?? 0
    );
    if (count === 0) {
      return;
    }
    // (its speed without its boost: a fast kart's flight boosted up to a cap)
    const bonus = ringBonus(
      racer.bonus,
      count,
      Math.abs(racer.speed) / (racer.bonus || 1)
    );
    if (bonus > racer.bonus) {
      this.racerService.setBonus(racer, bonus, RING_BOOST.time);
    }
    racer.vz += RING_BOOST.lift;
    if (racer === this.player) {
      this.speedFx.trigger(count >= 3 ? "pad" : "drift1");
      // (un peu plus haut à chaque anneau du même vol)
      this.playGame("kart-anneau", 1, Math.min(1.3, 0.94 + count * 0.06));
    }
  }

  private startTrick(racer: Racer) {
    if (racer.trick) {
      return;
    }
    racer.trick = true;
    racer.trickStart = performance.now();
  }

  /** The kart's view on its sprite sheet: leaning, drifting, a trick */
  private defineDriverPic(actions: Actions, now: number) {
    const player = this.player;
    let target = 0;
    if (actions.steer !== undefined) {
      target = -actions.steer;
    } else if (actions[MoveAction.turn_left]) {
      target = 1;
    } else if (actions[MoveAction.turn_right]) {
      target = -1;
    }
    const rate = Math.abs(target) > Math.abs(this.lean) ? LEAN_IN : LEAN_OUT;
    this.lean += Math.max(-rate, Math.min(rate, target - this.lean));
    if (player.status === RacerStatus.drifting) {
      this.lean = player.driftDirection === RotateDirection.left ? 1 : -1;
    }
    // (the angle the sprite shows the kart turned by: the headlights follow it)
    this.viewTurn = this.lean * LEAN_ANGLE;
    let pic = viewPic(this.viewTurn, player.driver.turntable);
    if (
      player.status === RacerStatus.drifting &&
      (player.driftDirection === RotateDirection.left ||
        player.driftDirection === RotateDirection.right)
    ) {
      const shake = this.ticks % 10;
      let frame = 1;
      if (shake > 6) {
        frame = 2;
      } else if (shake < 3) {
        frame = 0;
      }
      const fire: DriftFire = this.racerService.getDriftingFire(player, now);
      pic = DRIFT_PICS[player.driftDirection][fire][frame];
    } else if (player.spinUntil > now && !flipping(player, now)) {
      // Hit: spins round and round (as in the races; a heavy hit: a somersault)
      this.viewTurn = (now / 2.2) % 360;
      pic = viewPic(this.viewTurn, player.driver.turntable);
    } else if (player.figure > 0 && !player.figureRoll) {
      this.viewTurn = figureTurn(player);
      pic = viewPic(this.viewTurn, player.driver.turntable);
    } else if (player.trick && player.airborne) {
      const spin = (now - player.trickStart) / TRICK_SPIN_MS;
      this.viewTurn = Math.min(1, spin) * 360;
      pic = viewPic(this.viewTurn, player.driver.turntable);
    }
    if (this.controls.lookingBack && player.spinUntil <= now) {
      pic = viewPic(180 - this.lean * LEAN_ANGLE, player.driver.turntable);
    }
    this.racerService.updateRacerPic(player, pic);
  }

  /**
   * The next view (V, the pad's left stick, the touch button): kept in the settings;
   * its name (to show a moment)
   */
  cycleView(): string {
    const view = nextHubView(this.view());
    this.settings.update({ hubView: view });
    this.cinema.reset();
    return HUB_VIEW_LABELS[view];
  }

  /**
   * The height the cinema camera stays over at the scene's (x, y): the relief, the
   * props' solids, the decks and platforms (their highest floor), the water's surface
   */
  private readonly cinemaGround = (sx: number, sy: number): number => {
    const island = this.island;
    const terrain = this.terrain;
    if (!island || !terrain) {
      return Number.NaN;
    }
    const x = sx;
    const y = -sy;
    let top = island.heightAt(x, y);
    if (island.waterDepth(x, y) > 0 || island.isWater(x, y)) {
      top = Math.max(top, SEA_LEVEL) + CINEMA_WATER;
    }
    // (a solid of unknown height: Infinity, the camera kept away)
    top = Math.max(top, island.solidTop(x, y));
    // (the decks, the platforms, the climbing lanes: their highest floor there)
    return Math.max(
      top,
      terrain.at(Number.MAX_SAFE_INTEGER, () => terrain.heightAt(x, y))
    );
  };

  // ---- Rendering ----

  private render(alpha: number, delta: number, now: number) {
    const player = this.player;
    const deep = this.deep;
    if (deep?.active) {
      this.renderDeep(deep, alpha, delta, now);
      return;
    }
    deep?.renderSea(player, this.paused ? 0 : Math.min(0.1, delta / 1000));
    const island = this.island;
    const x = player.prevX + (player.x - player.prevX) * alpha;
    const y = player.prevY + (player.y - player.prevY) * alpha;
    // (each stage timed: the slow frames' detail, under the FPS)
    const stages = this.compileWatch;

    // (en construisant : les décors autour du milieu de l'île, pas du kart au ponton)
    const middle = this.archipel?.building ? this.archipel.base : null;
    const [px, py] = [middle?.x ?? x, middle?.y ?? y];
    this.workOnPlots(px, py);
    this.chunks.update(x, y);
    this.streets?.update(x, y);
    stages.lap("terrain");
    // (Lava Works' bowl out of sight from outside, under its crest: its props not
    // placed, its decks, rings, belts and lava not drawn; the camera's last frame)
    // (the robot factory's hall: from inside, the props outdoors not placed but what
    // its door shows)
    const eye = this.camera.position;
    const cull = this.craterCull;
    cull?.update(eye.x, -eye.y, eye.z);
    this.hallCull?.update(eye.x, -eye.y, eye.z);
    this.props.hideWhere(this.hallCull?.hider ?? cull?.hider ?? null);
    this.props.update(px, py);
    this.tickShadows(
      px + (middle ? this.archipel.view.x : 0),
      py + (middle ? this.archipel.view.y : 0)
    );
    stages.lap("décors");
    // (the grass mostly ahead: rotation 0 faces +y, 90 +x)
    const facing = degToRad(player.rotation);
    // (de l'avion, là-haut : pas un brin ne se voit)
    const aloft = this.guide.tour.high;
    if (this.grass && aloft) {
      this.grass.mesh.visible = false;
      this.grass.invalidate();
    } else {
      this.grass?.update(x, y, Math.sin(facing), Math.cos(facing));
    }
    this.crops?.update(x, y, Math.sin(facing), Math.cos(facing));
    this.tallCrops?.update(x, y, Math.sin(facing), Math.cos(facing));
    stages.lap("herbe");
    // (up the gorge's wall the kart is on the map under the plateau: its grass
    // is not the kart's)
    const onWall =
      this.features?.antiGravity()?.onWall(x, y, player.h) ?? false;
    this.trample?.advance(
      this.paused ? 0 : Math.min(0.1, delta / 1000),
      x,
      y,
      !player.airborne && !onWall
    );
    this.prefetch(x, y, now);
    stages.lap("chargement");

    this.renderPlayer(x, y, alpha, delta, now);
    stages.lap("kart");
    this.publishKart(now);
    const camera = this.camera;
    this.lookAtDiscovery(delta);
    // (paused: the clock, the weather and the sea stand still)
    const live = this.paused ? 0 : delta;
    // (an online party: the island's clock goes on in the pause, as everybody's)
    this.updateSky(
      live,
      camera.position,
      x,
      y,
      this.multi.active() ? delta : live
    );
    const arrow = windOnScreen(
      this.wind.angle,
      this.player.rotation,
      this.windArrow()
    );
    if (Math.abs(arrow - this.windArrow()) > 1) {
      this.windArrow.set(arrow);
    }
    this.water.update(
      Math.min(0.1, live / 1000),
      camera.position.x,
      camera.position.y
    );
    this.driveTraffic(live, x, y);
    // (in the prelude's tunnel under the sea: no sea drawn over it)
    this.water.follow(camera.position.x, -camera.position.y, camera.position.z);
    // (a view point: the waves and the foam held too, the captures compared)
    if (this.debugView) {
      this.water.setTime(FROZEN_WIND.time);
    }
    stages.lap("ciel et eau");
    const farCamera = this.farCamera;
    farCamera.position.copy(camera.position);
    farCamera.quaternion.copy(camera.quaternion);
    if (farCamera.fov !== camera.fov || farCamera.aspect !== camera.aspect) {
      farCamera.fov = camera.fov;
      farCamera.aspect = camera.aspect;
      farCamera.updateProjectionMatrix();
    }
    // (the far landmarks out of its view not drawn)
    if (this.farLandmarks) {
      farCamera.updateMatrixWorld();
      this.farLandmarks.cull(farCamera);
    }
    // (les bâtiments de la ville : ceux du champ de vision, la caméra à sa place ; le
    // miroir des découvertes regarde ailleurs : tous)
    this.props.sight(px, py, this.mirror?.active ? null : camera);
    const plots = this.archipel?.home ?? false;
    this.water.whole = plots;
    this.farTerrain?.update(
      camera.position.x,
      camera.position.y,
      plots ? 0 : this.hole
    );
    this.horizon?.update(
      px,
      py,
      camera.position.x,
      camera.position.y,
      plots ? 0 : this.hole
    );
    stages.lap("lointain");
    const light = this.kartLight;
    const beltLight = Math.max(
      MIN_BELT_LIGHT,
      Math.min(1, Math.max(light.r, light.g, light.b))
    );
    this.features?.render(
      now,
      player,
      beltLight,
      light,
      this.race?.racers ?? [player]
    );
    this.boostPads?.render(now, beltLight);
    this.shipPads?.render(now);
    this.stationPads?.render(now);
    this.treatPads?.render(now, beltLight);
    this.treatHops?.render(beltLight);
    this.courseCoins?.render(now);
    this.trail?.render(player, now, this.trailOpen());
    this.builtPads?.render(now, beltLight);
    this.lanes?.render(
      this.lanesClock(now),
      beltLight,
      this.bowlHides(this.lanesInBowl)
    );
    this.platforms?.render(now, beltLight);
    this.renderRace(alpha, now);
    this.bossMarkers?.render(
      now,
      this.race !== null,
      this.player.x,
      this.player.y
    );
    if (!this.race) {
      this.shoreMagnets?.render(now);
    }
    this.renderRemotes(now);
    stages.lap("circuits");
    const renderer = this.renderer;
    if (this.nodeFrames++ % 120 === 0) {
      this.adaptForNodes();
    }
    stages.lap("autre");
    const drawStart = performance.now();
    // (the screen: a compile for the mirror's image may have left its target set)
    renderer.setRenderTarget(null);
    // (the frame's draw calls and triangles: the renderer's counts never reset here)
    const counts = renderer.info.render;
    const callsBefore = counts.drawCalls;
    const trianglesBefore = counts.triangles;
    const sweep = this.sweep;
    const sky = this.dragonView;
    const draw = () => {
      // (le Dragon azur, au-dessus des nuages : l'île dessous n'est pas dessinée)
      sky?.veil(this.scene, this.farScene, this.skyKept());
      // (the debug's sweep: a layer hidden for this draw only, a pass left out)
      const hidden = sweep ? this.sweepHide(sweep.hide) : null;
      // (les ombres au sol « cachées » : le masque coupé pour ce dessin)
      const shadowLight = HUB_SHADOW_MAP.uShadowMapLight.value;
      const shadowOn = shadowLight.z;
      if (sweep?.hide.includes("ombres au sol")) {
        shadowLight.z = 0;
      }
      renderer.clear();
      if (sweep?.skip !== "far" && sweep?.skip !== "all") {
        renderer.render(this.farScene, farCamera);
      }
      renderer.clearDepth();
      // (l'accueil de l'archipel : la passe lointaine seule)
      if (!plots && sweep?.skip !== "near" && sweep?.skip !== "all") {
        renderer.render(this.scene, camera);
      }
      sky?.unveil();
      for (const object of hidden ?? []) {
        object.visible = true;
      }
      shadowLight.z = shadowOn;
    };
    if (this.motionBlur) {
      // (le style dessiné, étape 3e : ses contours tracés par la même passe, l'image
      // dans sa cible comme l'écran ; des uniformes seulement, rien à compiler)
      this.motionBlur.setOutline(
        !plots && this.outlinesOn(),
        camera,
        this.skyState.night,
        (this.scene.fog as Fog).far
      );
      // (a boost on the Ultra profile, the lava's heat, the outlines: through the
      // target, in one pass, else as is)
      this.motionBlur.render(
        renderer,
        this.blurAmount,
        draw,
        this.hazeAmount(island, delta)
      );
    } else {
      draw();
    }
    this.perf.frame(
      renderer,
      performance.now() - drawStart,
      counts.drawCalls - callsBefore,
      counts.triangles - trianglesBefore
    );
    stages.lap("rendu");
    stages.lap("autre");
    this.renderDiscovery(x, y, delta, now);
    stages.lap("découverte : cadre");
    this.aimTalk(x, y);
    if (!this.silent) {
      this.kartSound();
    }

    if (now - this.hudAt > 250) {
      this.hudAt = now;
      const watched = this.compileWatch.read();
      this.hud.set({
        // (up a climbing lane, its sheet lying under a place: not at it)
        site: this.features?.antiGravity()?.onWall(x, y, this.player?.h)
          ? null
          : island.siteNear(x, y, SITE_RANGE, this.player?.h),
        biome:
          this.aloft.zoneName(this.i18n.language() === "en") ??
          this.skyGarden.zoneName() ??
          this.tiny.zoneName() ??
          (inCanyon(x, y, this.player?.h ?? 0)
            ? this.i18n.t("hud.place.canyon")
            : inGrotto(x, y, this.player?.h ?? 0)
              ? this.i18n.t("hud.place.grotto")
              : null) ??
          (inBrumevase(x, y, this.player?.h ?? 0)
            ? this.i18n.t("hud.place.brumevase")
            : null) ??
          (inGolf(x, y, this.player?.h ?? 0)
            ? this.i18n.t("hud.place.golf")
            : null) ??
          (inSandworm(x, y, this.player?.h ?? 0)
            ? this.i18n.t("hud.place.sandworm")
            : null) ??
          (inIxcalune(x, y, this.player?.h ?? 0)
            ? this.i18n.t("hud.place.ixcalune")
            : null) ??
          this.eastName(x, y) ??
          (this.canopy.inside(x, y, this.player?.h ?? 0)
            ? this.i18n.t("hud.place.canopy")
            : null) ??
          (this.orrery.inside(x, y, this.player?.h ?? 0)
            ? this.i18n.t("hud.place.orrery")
            : null) ??
          (this.meteorite.inside(x, y, this.player?.h ?? 0)
            ? this.i18n.t("hud.place.meteorite")
            : null) ??
          (this.airport.inside(x, y, this.player?.h ?? 0)
            ? this.i18n.t("hud.place.airport")
            : null) ??
          (this.stadium.inside(x, y, this.player?.h ?? 0)
            ? this.i18n.t("hud.place.stadium")
            : null) ??
          (this.balloons.inside(x, y, this.player?.h ?? 0)
            ? this.i18n.t("hud.place.balloons")
            : null) ??
          (this.bayou.inside(x, y, this.player?.h ?? 0)
            ? this.i18n.t("hud.place.bayou")
            : null) ??
          (this.beach.inside(x, y, this.player?.h ?? 0)
            ? this.i18n.t("hud.place.beach")
            : null) ??
          (this.frogs.inside(x, y, this.player?.h ?? 0)
            ? this.i18n.t("hud.place.frogs")
            : null) ??
          (this.kermesse.inside(x, y, this.player?.h ?? 0)
            ? this.i18n.t("hud.place.kermesse")
            : null) ??
          (this.dam.inside(x, y, this.player?.h ?? 0)
            ? this.i18n.t("hud.place.dam")
            : null) ??
          this.oldTree.zoneName(this.i18n.language() === "en") ??
          this.sanctuary.zoneName(this.i18n.language() === "en") ??
          (this.fair.inside ? this.i18n.t("hud.place.fair") : null) ??
          (this.riviera.inside(x, y, this.player?.h ?? 0)
            ? this.i18n.t("hud.place.riviera")
            : null) ??
          this.galaName(x, y) ??
          this.forgeName(x, y) ??
          (this.toriis.inside ? this.i18n.t("hud.place.toriis") : null) ??
          (this.relay.inside ? this.i18n.t("hud.place.relay") : null) ??
          (this.treasures.inside ? this.i18n.t("hud.place.museum") : null) ??
          (this.treasures.inCupWing ? this.i18n.t("hud.place.cups") : null) ??
          this.zoneName(island, x, y),
        fps: Math.round(this.fps),
        compiles: watched.sync,
        hitches: watched.hitches,
        quality: this.qualityNow(),
        perfLog: perfLog(watched),
        profile: `${this.profile.name} ×${(this.renderer?.getPixelRatio() ?? 0).toFixed(2)}`,
        clock: formatHour(this.clock.hour()),
        weather: this.weatherName(),
        temperature: Math.round(
          MathUtils.lerp(
            this.weather.local.temperature,
            this.weather.local.nightTemperature,
            this.skyState.night
          )
        ),
        weatherIcon: this.inCrater()
          ? CRATER_WEATHER.icon
          : weatherIcon(this.weather.local, this.skyState.night),
        wind: windInfo(this.wind.strength),
        x: Math.round(x),
        y: Math.round(y),
      });
      // The hint steles' cards (opened near one: not in a race; held while it waits)
      let steleMode: "drive" | "hold" | "off" = this.paused ? "hold" : "drive";
      if (this.race) {
        steleMode = "off";
      }
      this.steles.observe(x, y, steleMode);
      // The notebook: the places and the animals near the kart (not while it waits,
      // nor in a race)
      // (nor from the plane: found by going there)
      if (!this.paused && !this.race && !this.guide.tour.aboard) {
        const animals = faunaAround(
          island,
          x,
          y,
          this.skyState.night,
          (bat) => this.mineBats?.seenFlying(bat.x, bat.y) ?? false
        );
        this.animalSound(now, animals, x, y);
        // (Gorge rouage's airship: seen from the kart's camera, out of the tunnels)
        const airship = this.airship?.sighting(
          camera,
          (gx, gy) => island.heightAt(gx, gy),
          (this.terrain?.inside ?? -1) >= 0
        );
        if (airship) {
          animals.push(airship);
        }
        // (les animaux rares : là, près du kart, à l'écran)
        for (const { animal } of this.rares) {
          const rare = animal.sighting(camera, x, y);
          if (rare) {
            animals.push(rare);
          }
        }
        this.onAnimals?.(animals);
        this.carnet.observe(
          x,
          y,
          { clock: formatHour(this.clock.hour()), weather: this.weatherName() },
          animals,
          player.h
        );
      }
    }
  }

  /**
   * The island's regions loaded ahead of the kart: around it (as far as its chunks are
   * drawn), and around where it will be soon at its speed (faster karts look further)
   */
  private prefetch(x: number, y: number, now: number) {
    if (now - this.prefetchAt < PREFETCH_EVERY) {
      return;
    }
    this.prefetchAt = now;
    const island = this.island;
    const player = this.player;
    const reach = Math.max(REGIONS_AROUND / 2, this.chunks.reach());
    island.ensureAround(x, y, reach);
    const speed = this.guide.tour.aboard
      ? this.guide.tour.pace / 60
      : player.speed;
    const lead = (Math.abs(speed) * PREFETCH_LEAD) / PHYSICS_STEP;
    if (lead > 1) {
      const sign = player.speed < 0 ? -1 : 1;
      island.ensureAround(
        x + Math.sin(player.angle) * lead * sign,
        y + Math.cos(player.angle) * lead * sign,
        reach
      );
    }
    if (now - this.dropAt >= DROP_EVERY) {
      this.dropAt = now;
      island.dropFar(x, y, REGIONS_AROUND);
    }
  }

  /** The focus held or let go (its button) */
  holdFocus(held: boolean) {
    this.focus.held = held && this.focusHud() !== null;
  }

  /** Nothing to look at any more (a race, the sea's floor, the island left) */
  private dropFocus() {
    this.focusToast = null;
    this.focus.reset();
    this.focusHud.set(null);
  }

  /**
   * A touch screen: the discovery the focus can look at, kept a while after its card
   * (FOCUS_TIME, near it), the same one as long as it is held
   */
  private toFocus(
    toast: CarnetToast | null,
    x: number,
    y: number,
    now: number
  ): CarnetToast | null {
    if (this.race) {
      if (this.focusToast) {
        this.dropFocus();
      }
      return toast;
    }
    const kept = this.focusToast;
    if (
      toast &&
      toast !== kept &&
      (toast.at || toast.place) &&
      !this.focus.held
    ) {
      this.focusToast = toast;
      this.focusUntil = now + FOCUS_TIME;
      this.focusHud.set(toast.name);
    } else if (kept) {
      const at = kept.at ?? kept.place;
      const far = !at || Math.hypot(at.x - x, at.y - y) > FOCUS_REACH;
      if (far || (now > this.focusUntil && !this.focus.held)) {
        // (let go first: the camera on its way back, then nothing)
        this.focus.held = false;
        this.focusHud.set(null);
        if (!this.focus.active) {
          this.focusToast = null;
        }
      }
    }
    return this.focusToast;
  }

  /** The focus: the camera of this frame turned to the discovery (hub-focus.ts) */
  private lookAtDiscovery(delta: number) {
    const obj = this.player.design?.obj;
    if (!obj || (!this.focus.held && !this.focus.active)) {
      return;
    }
    const seen = this.focusToast
      ? (this.placeView ??
        (this.faunaTracker.active ? this.faunaTracker.focus : null))
      : null;
    this.focus.apply(
      this.camera,
      seen,
      obj.position.x,
      obj.position.y,
      obj.position.z,
      delta,
      this.focusGround
    );
  }

  private readonly focusGround = (x: number, y: number) =>
    this.terrain?.heightAt(x, y) ?? 0;

  /**
   * An animal just found, as long as its toast shows: the animal itself followed
   * (hub-fauna-track.ts), the triangle by the kart turned to it, the toast's rear-view
   * mirror on it (aimed from the kart's side), drawn into its frame. A place found the
   * same way (hub-place-view.ts: its landmark framed by its size, over the relief, from
   * its clearest side; inside its tunnel at a tunnel's mouth)
   */
  private renderDiscovery(x: number, y: number, delta: number, now: number) {
    const tracker = this.faunaTracker;
    const mirror = this.mirror;
    const renderer = this.renderer;
    const kart = this.player.design?.obj?.position;
    const toast = this.controls.isTouchDevice
      ? this.toFocus(this.carnet.toast(), x, y, now)
      : this.carnet.toast();
    const fresh = toast !== this.mirrorToast;
    if (fresh) {
      this.mirrorToast = toast;
      if (toast?.at) {
        const at = toast.at;
        this.faunaSeeds ??= new FaunaSeedReader();
        tracker.watch(
          at,
          // (its prop's foot: hub-props.ts PropPlacer; the mine's bats on its floor)
          (isCaveBat(at.prop, at.hue)
            ? tunnelFloorAt(this.island.info.tunnels, at.x, at.y)
            : this.island.heightAt(at.x, at.y)) - 0.5,
          this.faunaSeeds.read(renderer, at.x, -at.y, (seed) =>
            tracker.reseed(at, seed)
          ),
          // (the mine's bats: their cloud followed in its flight)
          () => this.mineBats?.flight(at.x, at.y) ?? null
        );
        this.placeView = null;
        this.compileWatch.lap("découverte : animal");
      } else if (toast?.place) {
        // (a place: its view worked out once, it does not move)
        const place = toast.place;
        tracker.stop();
        this.placeView = placeFocus(
          place,
          this.island.info.sites,
          this.island.info.tunnels ?? [],
          (gx, gy) => this.island.heightAt(gx, gy)
        );
        this.placeAim.x = place.x;
        this.placeAim.y = -place.y;
        this.compileWatch.lap("découverte : lieu");
      } else {
        tracker.stop();
        this.placeView = null;
        mirror?.stop();
      }
    }
    const placeView = this.placeView;
    if ((!tracker.active && !placeView) || !toast) {
      return;
    }
    const focus = placeView ?? tracker.focus;
    const groundAt = (gx: number, gy: number) =>
      this.terrain?.heightAt(gx, gy) ?? 0;
    const blocked = (gx: number, gy: number) => this.island.solidAt(gx, gy);
    if (!placeView) {
      tracker.update(
        HUB_WIND.uWindPhase.value,
        HUB_LIGHT.uNight.value,
        x,
        -y,
        kart?.z ?? 0
      );
    }
    this.compileWatch.lap("découverte : suivi");
    if (fresh) {
      // (world y = -map y; a place's: its clearest side, the kart's if it can)
      const side = focus.side ?? Math.atan2(-y - focus.y, x - focus.x);
      mirror?.watch(
        now,
        toast.time,
        placeView ? mirrorAngle(placeView, side, groundAt, blocked) : side
      );
    }
    this.compileWatch.lap("découverte : angle");
    const canvas = renderer.domElement.getBoundingClientRect();
    this.aimPointer(placeView ? this.placeAim : focus, canvas);
    if (!mirror?.active) {
      return;
    }
    const slot = this.carnet.mirrorSlot?.getBoundingClientRect() ?? null;
    this.compileWatch.lap("découverte : mise en page");
    mirror.hold(now, !!slot);
    mirror.render(
      renderer,
      this.scene,
      this.farScene.background as Color,
      focus,
      slot,
      canvas,
      now,
      delta,
      // (the device falling behind: the last image kept)
      this.fps >= MIRROR_MIN_FPS,
      groundAt,
      blocked,
      () => this.compileWatch.lap("découverte : image"),
      this.compileQueue !== null
    );
  }

  /**
   * The triangle by the kart (the toast's, carnet-pointer.component.ts): on a ring
   * round the kart on the screen (flattened: lying on the ground), where the animal is
   */
  private aimPointer(focus: FaunaFocus, canvas: DOMRect) {
    const pointer = this.carnet.pointerSlot;
    const obj = this.player.design?.obj;
    if (!pointer || !obj) {
      return;
    }
    const camera = this.camera;
    const m = camera.matrixWorld.elements;
    const bearing = faunaBearing(
      focus.x - obj.position.x,
      focus.y - obj.position.y,
      this.pointerRight.set(m[0], m[1], m[2]),
      this.pointerForward.set(-m[8], -m[9], -m[10])
    );
    // (the kart's sprite: centred on its object)
    const at = this.pointerAt.copy(obj.position).project(camera);
    const radius = pointerRadius(canvas.height);
    const px =
      canvas.left +
      (at.x + 1) * 0.5 * canvas.width +
      Math.sin(bearing) * radius;
    const py =
      canvas.top +
      (1 - at.y) * 0.5 * canvas.height -
      Math.cos(bearing) * radius * POINTER_FLAT;
    pointer.style.transform = `translate(${px.toFixed(1)}px, ${py.toFixed(1)}px) rotate(${bearing.toFixed(3)}rad)`;
    pointer.style.visibility = "visible";
  }

  /** Le sol où se tiennent les commissaires de coupe */
  private readonly cupGround = (x: number, y: number) =>
    this.island?.heightAt(x, y) ?? 0;

  /**
   * The talking character near the kart (hub-talk.ts): its bubble over its head on
   * the screen (its slot's transform, the page's px), on while its head is on the
   * screen and in sight; none in a race, the pause or the cinema view
   */
  private aimTalk(x: number, y: number) {
    const island = this.island;
    if (!island) {
      return;
    }
    this.cupHost.set(
      island.info.id === "island1" && this.player && !this.deep?.active
        ? cupHostAt(x, y, this.player.h, this.cupGround)
        : null
    );
    if (this.talkerIsland !== island) {
      this.talkerIsland = island;
      // (the island's characters, and the challenges' givers: theme-table.ts; the
      // prelude's mentor: her lines by the step, prelude.service.ts)
      this.talker = new HubTalk(
        [
          ...(island.info.npcs ?? []),
          ...themeNpcs(),
          ...schoolNpcs(),
          ...villageNpcs(),
          ...(island.info.id === "island1"
            ? [
                ...isletNpcs(),
                ...climbNpcs(),
                ...canyonNpcs(),
                ...brumevaseNpcs(),
                ...fairNpcs(),
                ...golfNpcs(),
                ...sandwormNpcs(),
                ...ixcaluneNpcs(),
                ...toriiNpcs(),
                ...cargoNpcs(),
                ...blackNpcs(),
                ...canopyNpcs(),
                ...damNpcs(),
                ...beachNpcs(),
                ...frogsNpcs(),
                ...kermesseNpcs(),
                ...relayNpcs(),
                ...treasureNpcs(),
                ...orreryNpcs(),
                ...meteoriteNpcs(),
                ...airportNpcs(),
                ...stadiumNpcs(),
                ...balloonNpcs(),
                ...bayouNpcs(),
                ...forgeNpcs(),
              ]
            : []),
        ],
        (npc) =>
          this.prelude?.lines(npc.id) ??
          (npc.id === FORECASTER ? [this.forecastLine()] : null) ??
          this.questLines?.(npc.id) ??
          this.giverLines?.(npc.id) ??
          null
      );
    }
    const deep = this.deep?.active ? this.deep : null;
    const aloft = deep ? null : this.aloft.talker;
    const garden = deep ? null : this.skyGarden.talker;
    const tiny = deep ? null : this.tiny.talker;
    const tree = deep ? null : this.oldTree.talker;
    const keeper = deep ? null : this.sanctuary.talker;
    const talker =
      deep?.talker ?? aloft ?? garden ?? tiny ?? tree ?? keeper ?? this.talker;
    if (!talker || talker.npcs.length === 0) {
      return;
    }
    const slot = this.talkSlot;
    const camera = this.camera;
    const canvas = this.renderer.domElement.getBoundingClientRect();
    const hidden =
      !slot || !!this.race || this.paused || this.view() === "cinema";
    const groundAt =
      deep?.heightAt ??
      (aloft ? this.aloft.groundAt : null) ??
      (garden ? this.skyGarden.groundAt : null) ??
      (tiny ? this.tiny.groundAt : null) ??
      (tree ? this.oldTree.groundAt : null) ??
      (keeper ? this.sanctuary.groundAt : null) ??
      ((gx: number, gy: number) =>
        this.kartClimb.groundOver(gx, gy, island.heightAt(gx, gy)));
    let placed = false;
    const shown = talker.update(x, y, hidden, (npc) => {
      const head = this.talkHead.set(
        npc.x,
        -npc.y,
        (npc.h ?? groundAt(npc.x, npc.y)) + npc.head + TALK_OVER
      );
      placed =
        talkScreen(head, camera, canvas, this.talkAt, this.talkScratch) !==
        null;
      return placed && talkInSight(camera.position, head, groundAt);
    });
    if (shown !== this.talk()) {
      this.talk.set(shown);
      if (shown?.on && shown.npc.id === FORECASTER) {
        this.forecast.told();
      }
    }
    if (slot && shown && placed) {
      const at = this.talkAt;
      slot.style.transform = `translate(${at.x.toFixed(1)}px, ${at.y.toFixed(1)}px)`;
    }
  }

  /** The one speaking has something else to say now (a quest taken, given back) */
  refreshTalk() {
    this.talker?.refresh();
    this.skyGarden.talker?.refresh();
  }

  /** Old Brumaire's line now: the weather he announces (alone on the island) */
  private forecastLine(): string {
    return this.multi.active()
      ? FORECAST_ONLINE
      : this.forecast.line(this.clock.total(), this.weather?.here?.weather.id);
  }

  /** The kart and the chase camera behind it (as in the races) */
  private readonly keptInSky: (Object3D | null)[] = [];

  /** Ce qui reste dessiné au-dessus des nuages : le ciel, le kart, ses lumières */
  private skyKept(): readonly (Object3D | null)[] {
    const kept = this.keptInSky;
    kept.length = 0;
    kept.push(
      this.sky?.group ?? null,
      this.player.design?.obj ?? null,
      this.kartLights?.group ?? null,
      this.driftFx?.group ?? null
    );
    return kept;
  }

  private renderPlayer(
    x: number,
    y: number,
    alpha: number,
    delta: number,
    now: number
  ) {
    const player = this.player;
    const obj = player.design?.obj;
    if (!obj) {
      return;
    }
    const rotation =
      player.prevRotation +
      normalizeAngle(player.rotation - player.prevRotation) * alpha;
    const angle = degToRad(rotation - 90);
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    // (rapetissé : tout ce qui se mesure au kart le suit, caméra comprise)
    const size = this.shrinking.frame(alpha);
    if (size < 1) {
      this.shrinking.stand(this.underWheels(x, y), Math.min(0.1, delta / 1000));
    }
    const sees = seesFrom(size);
    if (this.camera && this.camera.near !== sees) {
      this.camera.near = sees;
      this.camera.updateProjectionMatrix();
    }
    const spriteBack = PLAYER_SPRITE_BACK * size;
    obj.position.x = x - spriteBack * cos;
    obj.position.y = -y - spriteBack * sin;
    const fall = this.racerService.getFallView(
      player,
      now,
      this.race ? RACE_RESPAWN_DELAY : RESPAWN_DELAY
    );
    const terrain = this.terrain;
    const ground = Number.isNaN(player.h)
      ? terrain.heightAt(x, y)
      : player.prevH + (player.h - player.prevH) * alpha;
    // (in the shallows: down to its depth, its wheels under the waterline)
    const tall = (player.design.geometry?.parameters.height ?? 0) * size;
    // (down to how deep it has sunk: deeper in the deep water, until it closes over)
    const sunk =
      player.sunk > 0.01
        ? tall *
          (WADE_VIEW_SINK[0] +
            (WADE_VIEW_SINK[1] - WADE_VIEW_SINK[0]) *
              Math.min(DROWN_SHARE, player.sunk))
        : 0;
    this.sink +=
      (sunk - this.sink) * (1 - Math.exp(-delta / WADE_SINK_SMOOTHING));
    // (out at sea, on its floor: down to its surface as drawn, the sea's level and
    // its waves, so it sinks into it as into a river)
    const atSea = !this.shoreCarry && terrain.isSea(x, y);
    this.seaCalm +=
      ((atSea && !player.floats ? 1 : 0) - this.seaCalm) *
      (1 - Math.exp(-delta / SEA_CALM_SMOOTHING));
    this.water?.calm(x, y, this.seaCalm);
    // (the amphibious kart rides the waves: its own height is their surface)
    const onFlood = this.arenaWater !== null && this.wade > 0;
    const onWaves =
      ((atSea || onFlood) && player.floats) ||
      (this.krakenStage?.foe.deep ?? null) !== null;
    this.tiltPlayer(
      player,
      x,
      y,
      ground,
      rotation,
      atSea || onFlood,
      this.paused ? 0 : delta
    );
    const seaDrop =
      atSea && !player.airborne && !player.floats
        ? Math.max(
            0,
            terrain.heightAt(x, y) -
              SEA_LEVEL +
              (this.water?.surfaceDrop(x, y) ?? 0)
          )
        : 0;
    this.seaDrop +=
      (seaDrop - this.seaDrop) * (1 - Math.exp(-delta / SEA_DROP_SMOOTHING));
    obj.position.z =
      ground +
      player.zBeforeJump +
      this.racerService.getJumpHeight(player, now) +
      fall.z -
      this.sink -
      this.seaDrop;
    this.showWading(x, y, ground - this.seaDrop, delta);
    // (safe after a hit: blinking, as in the races)
    obj.visible =
      fall.visible &&
      (this.paused ||
        player.safeUntil <= now ||
        Math.floor(now / 80) % 2 !== 0);
    // (the lamps at the kart's front: its foot is PLAYER_SPRITE_BACK behind the sprite)
    const width = player.driver.stats.width * size;
    const front = spriteBack + width * 0.5;
    const local = this.weather?.local;
    // (the lamps at the front of the sprite as seen, across the heading; the beams
    // aimed where the sprite shows the kart turned: steering, drifting, spinning)
    const aim = degToRad(rotation + this.viewTurn - 90);
    setHubHeadlights(
      obj.position.x + front * cos,
      obj.position.y + front * sin,
      obj.position.z,
      cos,
      sin,
      Math.cos(aim),
      Math.sin(aim),
      width,
      local ? Math.min(1, Math.max(local.fog, local.rain, local.drizzle)) : 0,
      // (up a climbing lane's wall: off, the ground they would light is where the
      // kart is on the map, not where it is drawn)
      fall.visible &&
        !this.kartClimb.on &&
        !(this.features?.antiGravity()?.onWall(x, y, ground) ?? false)
    );
    this.lamps?.update(Math.min(0.1, delta / 1000), x, y, ground);
    this.mineBats?.update(
      Math.min(0.1, delta / 1000),
      x,
      y,
      ground,
      (this.lamps?.level ?? 0) > 0
    );
    if (this.camera) {
      this.aerieView?.render(this.camera.position.x, -this.camera.position.y);
      if (this.ghostShip) {
        // (éteint avec son capitaine, le temps de la fin du combat)
        this.ghostShip.lit = this.capitaineView?.shipLights(now) ?? 1;
        this.ghostShip.render(
          now,
          this.camera.position.x,
          -this.camera.position.y
        );
      }
      this.nookView?.render(
        Math.min(0.1, delta / 1000),
        this.camera.position.x,
        -this.camera.position.y
      );
      this.spectralView?.render(
        Math.min(0.1, delta / 1000),
        this.camera.position.x,
        -this.camera.position.y,
        player,
        this.lantern.share
      );
      this.obsidianView?.render(
        Math.min(0.1, delta / 1000),
        this.camera.position.x,
        -this.camera.position.y
      );
      this.brumevaseView?.render(
        Math.min(0.1, delta / 1000),
        this.camera.position.x,
        -this.camera.position.y,
        this.camera.quaternion
      );
      this.sandwormView?.render(
        Math.min(0.1, delta / 1000),
        this.camera.position.x,
        -this.camera.position.y,
        this.camera.quaternion,
        this.player
      );
      this.golfView?.render(
        Math.min(0.1, delta / 1000),
        this.camera.position.x,
        -this.camera.position.y,
        this.camera.quaternion,
        this.player
      );
      this.ixcaluneView?.render(
        Math.min(0.1, delta / 1000),
        this.camera.position.x,
        -this.camera.position.y,
        this.camera.quaternion
      );
      this.eastCoast.render(
        Math.min(0.1, delta / 1000),
        this.camera.position.x,
        -this.camera.position.y,
        this.camera.quaternion
      );
      this.canopy.render(
        Math.min(0.1, delta / 1000),
        this.camera.position.x,
        -this.camera.position.y,
        this.camera.quaternion
      );
      this.meteorite.render(
        Math.min(0.1, delta / 1000),
        this.camera.position.x,
        -this.camera.position.y,
        this.camera.quaternion,
        x,
        y,
        this.player?.h ?? 0
      );
      const crowd = this.stadium.render(
        this.paused ? 0 : Math.min(0.1, delta / 1000),
        this.derby(),
        this.camera.position.x,
        -this.camera.position.y,
        this.camera.quaternion
      );
      if (crowd) {
        this.playGame(crowd);
      }
      this.airport.render(
        this.paused ? 0 : Math.min(0.1, delta / 1000),
        alpha,
        this.camera.position.x,
        -this.camera.position.y,
        this.camera.quaternion,
        this.clock.hour(),
        this.drawnKart(x, y)
      );
      for (const place of [this.balloons, this.bayou]) {
        place.render(
          this.paused ? 0 : Math.min(0.1, delta / 1000),
          alpha,
          this.camera.position.x,
          -this.camera.position.y,
          this.camera.quaternion,
          this.drawnKart(x, y)
        );
      }
      this.orrery.render(
        Math.min(0.1, delta / 1000),
        this.camera.position.x,
        -this.camera.position.y,
        this.camera.quaternion
      );
      this.beach.render(
        Math.min(0.1, delta / 1000),
        this.camera.position.x,
        -this.camera.position.y,
        this.camera.quaternion
      );
      this.kermesse.render(
        Math.min(0.1, delta / 1000),
        this.camera.position.x,
        -this.camera.position.y,
        this.camera.quaternion
      );
      this.frogs.render(
        Math.min(0.1, delta / 1000),
        this.camera.position.x,
        -this.camera.position.y,
        this.camera.quaternion
      );
      this.dam.render(
        Math.min(0.1, delta / 1000),
        this.camera.position.x,
        -this.camera.position.y,
        this.camera.quaternion
      );
      this.canyonView?.render(
        Math.min(0.1, delta / 1000),
        this.camera.position.x,
        -this.camera.position.y
      );
      this.grottoView?.render(
        Math.min(0.1, delta / 1000),
        this.camera.position.x,
        -this.camera.position.y,
        x,
        y
      );
      this.tiny.render(
        Math.min(0.1, delta / 1000),
        this.camera.position.x,
        -this.camera.position.y
      );
      this.oldTree.render(
        Math.min(0.1, delta / 1000),
        this.camera.position.x,
        -this.camera.position.y,
        this.camera.position.z
      );
      this.sanctuary.render(
        Math.min(0.1, delta / 1000),
        this.camera.position.x,
        -this.camera.position.y,
        HUB_LIGHT.uNight.value
      );
      this.fair.render(
        Math.min(0.1, delta / 1000),
        alpha,
        this.camera.position.x,
        -this.camera.position.y
      );
      this.riviera.render(
        Math.min(0.1, delta / 1000),
        this.camera.position.x,
        -this.camera.position.y,
        this.camera.quaternion
      );
      this.gala.render(
        Math.min(0.1, delta / 1000),
        this.camera.position.x,
        -this.camera.position.y,
        this.player,
        this.race?.course.id
      );
      this.forges.render(
        Math.min(0.1, delta / 1000),
        alpha,
        this.camera.position.x,
        -this.camera.position.y,
        this.player
      );
      this.toriis.render(
        Math.min(0.1, delta / 1000),
        this.camera.position.x,
        -this.camera.position.y,
        this.camera.quaternion
      );
      this.relay.render(
        Math.min(0.1, delta / 1000),
        this.camera.position.x,
        -this.camera.position.y,
        this.camera.quaternion
      );
      this.treasures.render(
        Math.min(0.1, delta / 1000),
        this.camera.position.x,
        -this.camera.position.y,
        this.camera.quaternion
      );
      this.kartClimb.render(
        Math.min(0.1, delta / 1000),
        this.camera.position.x,
        -this.camera.position.y
      );
      this.aloft.render(
        Math.min(0.1, delta / 1000),
        now,
        this.camera.position.x,
        -this.camera.position.y,
        this.mayGlide()
      );
      this.skyGarden.render(
        Math.min(0.1, delta / 1000),
        now,
        this.camera.position.x,
        -this.camera.position.y
      );
      this.isletsView?.render(
        Math.min(0.1, delta / 1000),
        this.terrain.islets?.time ?? 0,
        this.skyState.night,
        this.camera.position.x,
        -this.camera.position.y,
        player
      );
    }
    if (this.rares.length > 0) {
      const hour = this.clock.hour();
      const total = this.clock.total();
      for (const { animal, biome } of this.rares) {
        const sky = this.weather?.biomeNow[biome];
        animal.update(
          Math.min(0.1, delta / 1000),
          x,
          y,
          hour,
          total,
          sky ? (sky.fade > 0.5 ? sky.next : sky.weather).id : null,
          this.camera
        );
        // (ses sons prêts dès qu'il se montre : le premier part sans retard)
        if (
          animal.group.visible &&
          !this.silent &&
          !this.rareLoaded.has(animal.kind.species)
        ) {
          this.rareLoaded.add(animal.kind.species);
          for (const file of rareSoundFiles(animal.kind.species)) {
            void this.audio.buffer(file);
          }
        }
      }
    }
    const back = this.controls.lookingBack;
    const view = back ? -1 : 1;
    player.design.plane.rotation.y = degToRad(rotation - (back ? 0 : 180));
    // (a heavy hit: its somersault, the sprite turned in its plane)
    const flip = flipPose(player, now).angle;
    player.design.plane.rotation.z = flip;
    // The 3D kart: turned less than the sprite's view when steering (it shows the
    // wheels' turn), as much when drifting, spinning or in a trick
    const steerTurn = this.lean * LEAN_ANGLE;
    const drifting = player.status === RacerStatus.drifting;
    // (the scores: the pilot celebrates its place, scores-show.ts)
    const result = this.race ? this.raceResult() : null;
    const party =
      result && !result.battle
        ? celebration(
            scoresMood(result.position),
            performance.now() - this.scoresAt
          )
        : null;
    this.kartLights ??= new HubKartLights(this.scene);
    this.kartLights.update(obj.position);
    this.driftFx ??= new DriftFx(this.scene, new Vector3(0, 0, 1));
    const dt = Math.min(0.1, delta / 1000);
    this.frameDt = dt;
    this.driftFx.update(dt);
    this.driftFx.night = this.skyState.night;
    // (the amphibious kart's floats: out as it takes to the water, kept in a hop)
    const floating =
      player.floats &&
      (floatsOn(player, this.wade) || (player.airborne && this.floatShown > 0));
    const inflate = (floating ? delta : -delta) / FLOAT_INFLATE;
    this.floatShown = Math.min(1, Math.max(0, this.floatShown + inflate));
    let driftSide = 0;
    if (drifting) {
      if (player.driftDirection === RotateDirection.left) {
        driftSide = -1;
      } else if (player.driftDirection === RotateDirection.right) {
        driftSide = 1;
      }
    }
    // (une enclume à l'arrière : il se cabre, ses roues arrière au sol)
    this.rear +=
      ((this.challengeCourses?.burden.rear ?? 0) - this.rear) *
      Math.min(1, dt * 14);
    const rear = this.rear;
    this.kartSky.show(this.paused ? 0 : delta);
    const sky = this.kartSky.hud();
    if (sky !== undefined) {
      this.skyHud.set(sky);
    }
    this.kart3d.update(
      player,
      dt,
      angle,
      spriteBack,
      this.viewTurn - steerTurn * (drifting ? 0.35 : 0.8) + (party?.spin ?? 0),
      this.lean,
      {
        drift: driftSide,
        fire: driftSide ? this.racerService.getDriftingFire(player, now) : 0,
        fx: this.driftFx,
        size,
        top: this.shrinking.top,
        flip,
        lift: (party?.lift ?? 0) + rear * REAR_LIFT,
        arm: party?.arm ?? 0,
        float: this.floatShown,
        sail: this.glider.show(
          player,
          this.paused ? 0 : delta,
          player.glideVz !== null && !this.kartSky.flying
        ),
        rotors: this.kartSky.shown,
        squash: this.kartSky.squash,
        barrel: player.figureRoll ? degToRad(figureTurn(player)) : 0,
        claws: this.kartClimb.animate(player, this.mayClimb(), delta),
        studs: this.studs.animate(player, this.mayStud(), this.icy, delta),
        obsidian: this.obsidian.animate(this.mayBurn(), delta),
        lantern: this.lantern.animate(this.paused ? 0 : delta),
        pitch: this.tilt.pitch + rear,
        // (banked in its turns under the sail, or its rotors)
        roll:
          this.tilt.roll +
          glideRoll(this.lean, Math.max(this.glider.shown, this.kartSky.shown)),
      }
    );

    // (on a guided bounce's arc, la Forêt des Champignons : the arc is smooth, the
    // camera rides it with no lag — lagging under the kart thrown up off a big cap, it
    // went through the cap's underside)
    const onRails = this.kermesse.coaster.on;
    this.cameraGround =
      onRails ||
      this.guide.tour.aboard ||
      this.balloons.air.flying ||
      // (lancé par la météorite : elle monte avec lui)
      this.meteorite.geyser.phase === "rising" ||
      this.features?.flying(player)
        ? ground
        : this.cameraGround +
          (ground - this.cameraGround) *
            (1 -
              Math.exp(
                -delta /
                  (onWaves ? WAVE_CAMERA_SMOOTHING : CAMERA_GROUND_SMOOTHING)
              ));
    // (the ground ahead as the kart will come to it: up a deck's slope too, not the
    // island under it, hub-tunnels.ts heightToward; up to a brink only, a jump's
    // lip over the void read as the road's end, not as a dive to the lava)
    const ahead = onRails
      ? ground + CAMERA_SLOPE_PROBE * Math.tan(this.tilt.pitch)
      : terrain.heightToward(
          x,
          y,
          ground,
          x + CAMERA_SLOPE_PROBE * cos * view,
          y - CAMERA_SLOPE_PROBE * sin * view,
          CAMERA_EDGE_DROP
        );
    // (the slope of the road: a kerb climbed does not nod the camera)
    // (nor does the swell)
    const pitch = cameraSlopePitch(
      ground - player.curb,
      onWaves ? ground - player.curb : ahead,
      player.airborne
    );
    this.cameraPitch +=
      (pitch - this.cameraPitch) *
      (1 - Math.exp(-delta / CAMERA_SLOPE_SMOOTHING));
    // (the belvedere's flyover: its own shot, nothing else)
    if (this.panoramaCamera(now)) {
      return;
    }
    // (Destruction : le joueur hors course, la caméra derrière un survivant)
    if (this.spectate(alpha, delta, now)) {
      return;
    }
    // (l'archipel : la construction, vue du ciel)
    if (this.archipel?.film(this.camera, this.lookTarget)) {
      obj.quaternion.identity();
      this.kart3d.hidden = false;
      this.blurAmount = 0;
      this.speedLines?.draw(0, this.speedFx.tint, 0);
      this.cameraYaw = Number.NaN;
      this.cameraPull = 0;
      return;
    }
    // (le Grand Tour de l'île : derrière l'avion, le kart au fond de la soute caché)
    if (this.guide.tour.aboard) {
      this.kart3d.hidden = this.guide.tour.hidden;
      this.blurAmount = 0;
      this.speedLines?.draw(0, this.speedFx.tint, 0);
      this.cameraYaw = Number.NaN;
      this.cameraPull = 0;
      this.cameraFov("chase");
      this.guide.film(
        this.camera,
        this.lookTarget,
        alpha,
        this.paused ? 0 : delta / 1000
      );
      return;
    }
    // (le combat sur rails du Dragon azur : sa caméra, dans le ciel)
    if (this.dragonView) {
      obj.quaternion.identity();
      this.kart3d.hidden = false;
      this.blurAmount = 0;
      this.speedLines?.draw(0, this.speedFx.tint, 0);
      this.cameraYaw = Number.NaN;
      this.cameraPull = 0;
      this.dragonView.camera(this.camera, this.lookTarget, this.raceClock(now));
      return;
    }
    const camera = this.camera;
    const target = this.lookTarget;
    const walls = this.features?.antiGravity() ?? null;
    const locked =
      this.lockBoss(x, y, angle, this.paused ? 0 : delta, now) &&
      !this.debugView;
    // (an image comparison's view point: the chase camera, whatever the setting; in a
    // burrow too, no cinema shot fits in there)
    const chosen = this.view();
    const burrowed = chosen === "cinema" && this.burrowed(x, y, ground);
    const mode = this.debugView || burrowed || locked ? "chase" : chosen;
    // The boost's speed effects (none in the cinema view, nor paused)
    const speedFx = this.speedFx;
    speedFx.update(player, this.paused ? 0 : delta);
    const settings = this.settings.value;
    const feel = mode !== "cinema" && !party && settings.speedEffect;
    this.blurAmount =
      mode !== "cinema" && !party
        ? motionBlurAmount(settings, speedFx.blur)
        : 0;
    this.speedLines?.draw(
      mode !== "cinema" && !party && settings.speedLines ? speedFx.lines : 0,
      speedFx.tint,
      this.paused ? 0 : delta
    );
    // (the pilot's view: the kart hidden, the camera in its helmet; NaN: a sprite)
    const eye =
      mode === "first" ? this.kart3d.heightOver(player, EYE_SHARE) : Number.NaN;
    const introEnd = this.race?.introUntil ?? -1;
    const introLeft = introEnd < 0 ? 0 : introEnd - this.raceClock(now);
    const intro = introLeft > 0 && !back;
    this.kart3d.hidden = mode === "first" && !party && !intro;
    this.cameraYaw = Number.NaN;
    if (party && result) {
      // The scores: their own cinema shots, whatever the view
      this.scoresShot(obj, angle, scoresMood(result.position), delta);
    } else if (intro) {
      const kart = this.introKart;
      kart.x = obj.position.x + spriteBack * cos;
      kart.y = obj.position.y + spriteBack * sin;
      kart.z = obj.position.z;
      kart.heading = angle;
      introShot(
        INTRO_TIME - introLeft,
        kart,
        this.race!.course.racingLine.points,
        this.cinemaGround,
        camera.position,
        target
      );
    } else if (mode === "first") {
      // The pilot's eyes: over the kart's foot, a touch ahead
      const fx = obj.position.x + spriteBack * cos;
      const fy = obj.position.y + spriteBack * sin;
      camera.position.set(
        fx + EYE_AHEAD * size * cos * view,
        fy + EYE_AHEAD * size * sin * view,
        obj.position.z +
          (Number.isNaN(eye) ? player.driver.stats.width * 0.9 : eye)
      );
      target.set(
        fx + CAMERA_FOCUS * cos * view,
        fy + CAMERA_FOCUS * sin * view,
        camera.position.z - EYE_LOOK_DOWN + this.cameraPitch
      );
    } else if (
      mode !== "cinema" ||
      !this.cinemaShot(x, y, obj, angle, back, walls, delta, now)
    ) {
      // The chase camera behind the kart (the close view: nearer, lower)
      const close = mode === "close";
      // (une vue de debug « haute » : la caméra levée et reculée de `lift` px)
      const lock = locked ? this.bossLock.share : 0;
      const lift = (this.debugView?.lift ?? 0) + lock * LOCK_UP * size;
      const behind =
        (close ? CLOSE_BACK : CHASE_BACK) * (1 + lock * (LOCK_BACK - 1)) -
        (feel ? speedFx.recoil : 0) -
        (this.debugView?.lift ?? 0) * 0.8;
      // (le boss ciblé : autour du pied du kart, vers le boss ; sinon, le cap du kart)
      const yaw = locked ? this.bossLock.yaw : angle;
      const [cx, cy] = [Math.cos(yaw) * view, Math.sin(yaw) * view];
      const baseX = obj.position.x + spriteBack * (cos - Math.cos(yaw));
      const baseY = obj.position.y + spriteBack * (sin - Math.sin(yaw));
      if (locked) {
        this.cameraYaw = (yaw * 180) / Math.PI + 90;
      }
      const lower = close ? CAMERA_HEIGHT - CLOSE_HEIGHT : 0;
      const clearance = shrunkHeight(
        CAMERA_GROUND_CLEARANCE,
        size,
        this.shrinking.top
      );
      camera.position.x = baseX + behind * size * cx;
      camera.position.y = baseY + behind * size * cy;
      // (never inside a marked wall's rock, the kart with its back to it)
      this.kartClimb.keepCamera({ x, y, h: ground }, camera.position);
      this.dam.keepCamera({ x, y, h: ground }, camera.position);
      this.beach.keepCamera({ x, y, h: ground }, camera.position);
      this.frogs.keepCamera({ x, y, h: ground }, camera.position);
      camera.position.z =
        Math.max(
          // (player.z ne change jamais : c'est lui, à la taille du kart)
          this.cameraGround +
            shrunkHeight(player.z - lower, size, this.shrinking.top),
          terrain.heightToward(
            x,
            y,
            ground,
            camera.position.x,
            -camera.position.y
          ) + clearance,
          // (never under a wave rolling up behind the kart)
          onWaves
            ? this.rideSea(
                camera.position.x,
                -camera.position.y,
                this.terrain.flood?.(camera.position.x, -camera.position.y) ||
                  -Infinity
              ) + clearance
            : -Infinity
        ) + lift;
      target.set(
        baseX + CAMERA_FOCUS * cx,
        baseY + CAMERA_FOCUS * cy,
        this.cameraGround +
          shrunkHeight(player.z - lower, size, this.shrinking.top) -
          CAMERA_HEIGHT +
          this.cameraPitch * (1 - lock)
      );
      this.pullAtMouth(x, y, ground, delta);
      if (lock > 0) {
        const rise = lockRise(this.cameraPull * lock) * size;
        camera.position.z += rise;
        target.z += rise;
      }
      if (this.nookView && !this.debugView?.lift) {
        this.nooks.keepCamera({ x, y, h: ground }, camera.position);
        this.tiny.keepCamera({ x, y, h: ground }, camera.position);
        this.oldTree.keepCamera({ x, y, h: ground }, camera.position);
        this.sanctuary.keepCamera({ x, y, h: ground }, camera.position);
      }
      this.treasures.keepCamera({ x, y, h: ground }, camera.position);
      if (this.grottoView) {
        keepGrottoCamera({ x, y, h: ground }, camera.position);
      }
      if (lock > 0) {
        // (dos à un mur : penchée pour garder le kart dans l'image)
        const { position } = camera;
        const sight = Math.hypot(target.x - position.x, target.y - position.y);
        const tilt = Math.atan2(position.z - target.z, sight);
        const kept = lockTilt(
          (position.x - x) * -cx - (position.y + y) * cy,
          position.z - obj.position.z,
          tilt
        );
        target.z = position.z - sight * Math.tan(tilt + (kept - tilt) * lock);
      }
      const eye = this.debugView?.eye;
      const aim = this.debugView?.aim;
      if (eye && aim) {
        camera.position.set(eye[0], -eye[1], eye[2]);
        target.set(aim[0], -aim[1], aim[2]);
      }
    } else {
      this.cameraPull = 0;
    }
    // (the cinema with no shot framed: the chase camera's field)
    const lens =
      mode === "cinema" && Number.isNaN(this.cameraYaw) ? "chase" : mode;
    this.cameraFov(party ? "cinema" : lens, feel ? speedFx.fov : 0);
    // A strong boost's start: a short shake
    if (
      speedFx.shake > 0 &&
      mode !== "cinema" &&
      !party &&
      settings.cameraShake
    ) {
      camera.position.x += (Math.random() - 0.5) * speedFx.shake;
      camera.position.y += (Math.random() - 0.5) * speedFx.shake;
      camera.position.z += (Math.random() - 0.5) * speedFx.shake;
    }
    // Circuit Tina's anti-gravity sections (near them): the kart on the wall, the
    // camera rolling with it, as in the race (the cinema's shots: off them)
    if (walls) {
      const entered = walls.place(
        obj,
        camera,
        target,
        x,
        y,
        ground,
        angle,
        delta
      );
      if (entered && !this.silent) {
        this.audio.synth((ctx, out) => playAntiGravitySound(ctx, out));
      }
    } else {
      obj.quaternion.identity();
      camera.up.set(0, 0, 1);
    }
    // (on a marked wall: laid on it, the camera with it)
    if (this.kartClimb.on || this.kartClimb.rig.active) {
      this.kartClimb.pose(
        obj,
        camera,
        target,
        { x, y, h: ground, rotation },
        terrain.heightAt(x, y),
        this.paused ? 0 : delta,
        mode === "first"
      );
    }
    // (on vient de sauter de l'avion : la caméra le quitte en douceur)
    this.guide.film(camera, target, alpha, this.paused ? 0 : delta / 1000);
    camera.lookAt(target);
    if (player.status === RacerStatus.drifting && this.ticks % 10 > 5) {
      obj.position.x += 0.1;
    }
  }

  /**
   * La caméra sur le boss ciblé, cette image (boss/boss-lock.ts), le cap du kart en rad ;
   * vrai : c'est elle qui tourne la caméra. Jamais sur rails, ni sur une paroi grimpée
   */
  private lockBoss(
    x: number,
    y: number,
    heading: number,
    delta: number,
    now: number
  ): boolean {
    const { race, bossLock, bossSeen } = this;
    const fight =
      race instanceof HubBossFight &&
      !race.foe.ride &&
      !race.foe.lockless &&
      !race.outcome
        ? race
        : null;
    this.controls.lookLocks = fight !== null;
    if (fight) {
      bossLock.key(this.controls.isDown(ControlsKey.look_back));
    } else {
      bossLock.wanted = false;
    }
    const climbing = this.kartClimb.on || this.kartClimb.rig.active;
    const at = fight && !climbing ? fight.gaze(this.raceClock(now)) : null;
    if (at) {
      bossSeen.bearing = Math.atan2(y - at.y, at.x - x);
      bossSeen.distance = Math.hypot(at.x - x, at.y - y);
    }
    // (hors de vue un moment : la caméra garde sa direction)
    bossLock.step(heading, at === null ? null : bossSeen, delta);
    const hud = fight ? bossLock.wanted : null;
    if (hud !== this.lockHud()) {
      this.lockHud.set(hud);
    }
    return bossLock.share > 0;
  }

  /**
   * The chase camera behind a kart gone into a tube through a cliff (the prelude's
   * tunnel): out of the tube, under the cliff's face rising before the portal, it is
   * pulled toward the kart (into the tube), then let go of smoothly; as well with a
   * wall between the two (a kart stopped with its back to it: hub-camera.ts wallPull)
   */
  private pullAtMouth(x: number, y: number, ground: number, delta: number) {
    const terrain = this.terrain;
    const island = this.island;
    const camera = this.camera.position;
    // (up a climbing lane, its sheet under the deck or the plateau: no tube, the lane
    // keeps the camera; pulled there, it came onto the kart, out of sight)
    if (this.features?.antiGravity()?.climbs.inLane(x, y, ground)) {
      this.cameraPull = 0;
      return;
    }
    const inTube = (px: number, py: number) =>
      terrain.at(ground, () => terrain.sheltered(px, py));
    // (the kart in a tube, or on its apron under the island's ground: a mouth; afloat
    // in the trough of a wave, under the sea's level: none)
    const under =
      !!island &&
      (inTube(x, y) ||
        (!terrain.isSea(x, y) &&
          ground < island.heightAt(x, y) - CAMERA_MOUTH_CLEAR));
    const need = under
      ? mouthPull(
          inTube,
          (px, py) => island.heightAt(px, py),
          x,
          y,
          camera.x,
          -camera.y,
          camera.z,
          CAMERA_MOUTH_CLEAR
        )
      : wallPull(
          (px, py) => terrain.solidTop(px, py),
          x,
          y,
          camera.x,
          -camera.y,
          camera.z
        );
    this.cameraPull =
      need >= this.cameraPull
        ? need
        : need +
          (this.cameraPull - need) * Math.exp(-delta / CAMERA_MOUTH_RELEASE);
    if (this.cameraPull < 0.05) {
      this.cameraPull = 0;
      return;
    }
    // (toward the kart's foot: the scene's x, -y)
    const dx = x - camera.x;
    const dy = -y - camera.y;
    const length = Math.hypot(dx, dy);
    if (length > 0.001) {
      // (past the kart's foot too, a step: mouthPull's `beyond`)
      const t = this.cameraPull / length;
      camera.x += dx * t;
      camera.y += dy * t;
    }
  }

  /**
   * The cinema view's shot this frame (hub-camera.ts) on the camera and its target;
   * false: none frames the kart (looking back, up an anti-gravity wall, in a tunnel:
   * the chase camera then)
   */
  private cinemaShot(
    x: number,
    y: number,
    obj: Object3D,
    angle: number,
    back: boolean,
    walls: HubAntiGravity | null,
    delta: number,
    now: number
  ): boolean {
    const terrain = this.terrain;
    const player = this.player;
    if (
      back ||
      terrain.inside >= 0 ||
      terrain.sheltered(x, y) ||
      this.underRoof(x, y) ||
      (walls &&
        (walls.rig.cameraRoll > 0.01 ||
          walls.onWall(x, y, player.h) ||
          walls.climbs.inLane(x, y, player.h)))
    ) {
      this.cinema.reset();
      return false;
    }
    const foot = PLAYER_SPRITE_BACK;
    const framed = this.cinema.update(
      {
        x: obj.position.x + foot * Math.cos(angle),
        y: obj.position.y + foot * Math.sin(angle),
        z: obj.position.z,
        heading: angle,
        speed: Math.abs(player.speed) * 60,
      },
      now,
      this.paused ? 0 : delta,
      this.cinemaGround
    );
    if (!framed) {
      return false;
    }
    const camera = this.camera;
    camera.position.copy(this.cinema.position);
    this.lookTarget.copy(this.cinema.target);
    const dx = this.lookTarget.x - camera.position.x;
    const dy = this.lookTarget.y - camera.position.y;
    // (scene heading (cos, sin) = the rotation - 90°)
    this.cameraYaw = (Math.atan2(dy, dx) * 180) / Math.PI + 90;
    return true;
  }

  /** The scores' shot this frame (race/scores-show.ts) on the camera and its target */
  private scoresShot(
    obj: Object3D,
    angle: number,
    mood: ScoresMood,
    delta: number
  ) {
    const foot = PLAYER_SPRITE_BACK;
    this.scoresCamera.update(
      {
        x: obj.position.x + foot * Math.cos(angle),
        y: obj.position.y + foot * Math.sin(angle),
        z: obj.position.z,
        heading: angle,
        speed: Math.abs(this.player.speed) * 60,
      },
      mood,
      performance.now() - this.scoresAt,
      delta,
      this.cinemaGround,
      {
        fov: hubViewFov("cinema", this.camera.aspect),
        aspect: this.camera.aspect,
      }
    );
    this.camera.position.copy(this.scoresCamera.position);
    this.lookTarget.copy(this.scoresCamera.target);
    const dx = this.lookTarget.x - this.camera.position.x;
    const dy = this.lookTarget.y - this.camera.position.y;
    this.cameraYaw = (Math.atan2(dy, dx) * 180) / Math.PI + 90;
  }

  /** The camera's field of view for this view (its projection redone on a change) */
  private cameraFov(mode: HubView, boost = 0) {
    const fov = hubViewFov(mode, this.camera.aspect) + boost;
    if (Math.abs(this.camera.fov - fov) > 0.01) {
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
    }
  }

  /**
   * The hour goes on and the weather with it: the light, the sky, the fog, the sea, the
   * particles, the ground of each biome, the kart's colors and grip
   */
  /**
   * The fireflies' lights near the kart (map px): their x, y in the scene, kept from
   * a look-up to the next (FIREFLY_LIGHTS)
   */
  private fireflyLights(x: number, y: number): readonly number[] {
    const island = this.island;
    const [atX, atY, at] = this.lightsAt;
    const now = performance.now() / 1000;
    if (
      !island ||
      (Math.hypot(x - atX, y - atY) < LIGHTS_STEP &&
        Math.abs(now - at) < LIGHTS_EVERY)
    ) {
      return this.lights;
    }
    this.lightsAt = [x, y, now];
    this.lights.length = 0;
    const type = island.info.propTypes.indexOf(FIREFLY_LIGHTS);
    for (const [bit, reach] of FIREFLY_LIGHT_BITS) {
      for (const prop of island.propsNear(type, bit, x, y, LIGHTS_REACH)) {
        // (a model's front, its +y: along the map's (-sin, -cos); the scene's y up)
        const out = reach * prop.scale;
        this.lights.push(
          prop.x - Math.sin(prop.rotation) * out,
          -(prop.y - Math.cos(prop.rotation) * out)
        );
      }
    }
    return this.lights;
  }

  /**
   * The ground under a rain drop at (sx, sy) (the scene's coordinates): none in a
   * tunnel, under a roof or a rock (a prop's solid over the ground), on the water
   */
  private impactSpot(sx: number, sy: number, out: [number]): number {
    const terrain = this.terrain;
    if (!terrain) {
      return SPOT_NONE;
    }
    const x = sx;
    const y = -sy;
    if (
      terrain.sheltered(x, y) ||
      this.underRoof(x, y) ||
      terrain.solidTop(x, y) > -Infinity
    ) {
      return SPOT_NONE;
    }
    out[0] = terrain.heightAt(x, y);
    return terrain.isWater(x, y) ? SPOT_WATER : SPOT_GROUND;
  }

  /** Where the camera looks, on the ground's plane (rad) */
  private viewAngle(camera: PerspectiveCamera): number {
    camera.getWorldDirection(this.viewDir);
    return Math.atan2(this.viewDir.y, this.viewDir.x);
  }

  /**
   * The ambience where the kart is (each frame): its ground's loop (the biome, a
   * cave; the crickets at night), the weather over it, a thunder after a flash
   */
  private ambienceSound(
    dt: number,
    x: number,
    y: number,
    local: {
      rain: number;
      drizzle: number;
      wind: number;
      snow: number;
      sand: number;
      lightning: number;
    }
  ) {
    const island = this.island;
    if (!island) {
      return;
    }
    const cave = (this.terrain?.inside ?? -1) >= 0;
    const place = {
      biome: island.inside(x, y) ? island.biomeAt(x, y).id : "sea",
      night: this.skyState.night,
      cave,
      space: (this.player?.h ?? 0) > SPACE_FROM,
      weather: local,
    };
    const targets = ambienceTargets(place);
    const street = targets.get("town");
    if (street) {
      targets.set("town", street * (1 - indoors(x, y)));
    }
    const village = Math.min(
      ...island.info.sites
        .filter((site) => site.kind === "village")
        .map((site) => Math.hypot(site.x - x, site.y - y))
    );
    const larks = this.skylarks.update(dt, place, village);
    if (larks > 0) {
      targets.set("meadow", larks);
    }
    // (une course, un boss, une arène : leur propre musique ; le jazz est à la balade)
    const race = this.race;
    this.radio.ride(
      !race && !this.silent && !!this.player && this.challengeMarks === null,
      place.biome,
      dt
    );
    // (l'autoradio joue : la musique de l'île se tait)
    if (
      race ||
      this.challengeTune ||
      this.podium ||
      this.silent ||
      !this.player ||
      this.radio.audible()
    ) {
      this.music.hush();
    } else {
      this.music.update(
        dt,
        musicStateOf(
          this.player,
          { ...place, height: island.heightAt(x, y) },
          this.remotes?.kartRacers() || []
        ),
        this.challengeMarks !== null
      );
    }
    if (!cave && !place.space) {
      const fall = waterfallNear(island, x, y);
      if (fall > 0.001) {
        targets.set(
          "waterfall",
          Math.min(1, (targets.get("waterfall") ?? 0) + fall)
        );
      }
      this.treantSound(x, y);
    }
    this.ambienceMix.step(targets, dt);
    const loops = this.placeNoises(island, x, y, place.space, dt);
    this.audio.updateAmbience(new Map([...this.ambienceMix.heard(), ...loops]));
    if (this.events.struck && !cave) {
      const thunder = thunderFor(local.lightning);
      this.audio.playFile(
        THUNDER_URLS[thunder.kind],
        thunder.volume,
        1,
        "ambience",
        thunder.delay
      );
    }
  }

  /** Les lieux autour du kart (place-sounds.ts) : leurs coups joués, leurs boucles */
  private placeNoises(
    island: Island,
    x: number,
    y: number,
    apart: boolean,
    dt: number
  ) {
    const { airship, player } = this;
    let away: number | null = null;
    if (airship && player) {
      const { spot } = airship;
      const at = airship.where(island.heightAt(spot.x, spot.y), this.airshipAt);
      away = Math.hypot(at.x - x, -at.y - y, at.z - player.h);
    }
    const shots = this.placeSounds.update(
      island,
      {
        x,
        y,
        apart,
        airship: away,
        train: player ? this.forges.rolling(x, y) : null,
        cars: this.traffic?.sim.vehicles ?? [],
        belt: (player?.belt ?? 1) !== 1,
        lavaWarn: this.lavaNow(performance.now())?.phase === "warn",
        rides: this,
      },
      dt
    );
    // (les sons d'un lieu, chargés avant d'y arriver)
    for (let k = this.placeSounds.arriving.length; k > 0; k--) {
      for (const url of readySounds(this.placeSounds.arriving.pop())) {
        void this.audio.buffer(url);
      }
    }
    for (const { id, volume, rate } of this.silent ? [] : shots) {
      const sound = gameSound(id);
      if (sound) {
        this.audio.playFile(
          sound.url,
          sound.volume * (volume ?? 1),
          rate,
          "ambience"
        );
      }
    }
    return this.placeSounds.loops();
  }
  private readonly airshipAt = new Vector3();

  /** A notification's card shown: its sound (a place, the notebook, a success) */
  private noticeSound = (notice: Notice) => {
    const sound = noticeSound(notice);
    if (sound && !this.silent) {
      this.audio.playFile(sound.url, sound.volume);
    }
  };

  /**
   * The animals around (the notebook's, every quarter of a second): now and then one
   * of them calls; the treants among them kept for their steps (treantSound)
   */
  private animalSound(
    now: number,
    animals: readonly FaunaSighting[],
    x: number,
    y: number
  ) {
    this.treantsNear = animals.filter((a) => a.species === "treant" && a.at);
    const cry = this.animalCalls.update(now / 1000, animals, x, y);
    if (cry && !this.silent) {
      this.audio.playFile(cry.url, cry.volume, cry.rate, "ambience");
    }
  }

  /** The treants near the kart: a thud and a creak at each of their steps */
  private treantSound(x: number, y: number) {
    for (const treant of this.treantsNear) {
      const at = treant.at!;
      let seed = this.treantSeeds.get(treant.key);
      if (seed === undefined) {
        // (its seed from the GPU, as its shader walks it: the guess meanwhile)
        seed = faunaSeedGuess(at.x, -at.y);
        this.treantSeeds.set(treant.key, seed);
        if (this.renderer) {
          this.faunaSeeds ??= new FaunaSeedReader();
          void this.faunaSeeds
            .seedOf(this.renderer, at.x, -at.y)
            .then((s) => this.treantSeeds.set(treant.key, s));
        }
      }
      const stride = treantStride(seed, HUB_WIND.uWindPhase.value);
      if (!this.treantSteps.step(treant.key, stride.phase, stride.moving)) {
        continue;
      }
      // (where it walks: its lane turned and scaled with its prop, y down the island)
      const scale = at.scale || 1;
      const cos = Math.cos(at.rotation ?? 0) * scale;
      const sin = Math.sin(at.rotation ?? 0) * scale;
      const tx = at.x + stride.x * cos - stride.y * sin;
      const ty = at.y - (stride.x * sin + stride.y * cos);
      if (this.silent) {
        continue;
      }
      for (const s of treantStepSounds(Math.hypot(tx - x, ty - y))) {
        this.audio.playFile(s.url, s.volume, s.rate, "ambience");
      }
    }
  }

  /** L'heure de l'image : celle de l'île ; vue du ciel de l'archipel, le plein jour */
  private skyHour(): number {
    return this.archipel?.aloft ? BUILD_HOUR : this.clock.hour();
  }

  private updateSky(
    delta: number,
    camera: Vector3,
    x: number,
    y: number,
    clockDelta = delta
  ) {
    const dt = Math.min(0.1, delta / 1000);
    this.clock.advance(clockDelta);
    const hour = this.skyHour();
    const sky = skyAt(hour, this.skyState);
    const day = daylightAt(hour);
    const weather = this.weather;
    // (the weather forced: the N key's, an online host's)
    // (en construisant, le grand soleil : le relief se lit)
    const forced = this.archipel?.aloft ? BUILD_WEATHER : this.clock.weather();
    if (weather.schedule.forced !== forced) {
      weather.schedule.forced = forced;
      weather.snap();
      this.hudAt = 0;
    }
    // (the weather Old Brumaire announced: free on the island, alone only)
    weather.schedule.announced =
      this.race || this.bossFight() || this.multi.active()
        ? null
        : (this.rainTest ?? this.forecast.current(this.clock.total()));
    // (Lava Works' crater round the camera: its smoky sky, its dry weather)
    const crater = this.crater;
    crater?.update(
      camera.x,
      -camera.y,
      camera.z,
      sky.night,
      this.camera?.far ?? Infinity
    );
    const smoke = crater?.view ?? 0;
    weather.crater = smoke;
    weather.update(dt, this.clock.total(), x, y, this.island);
    const local = weather.local;
    this.events.update(dt, local.lightning, local.quake);
    this.ambienceSound(Math.min(0.1, delta / 1000) || 1 / 60, x, y, local);
    applyWeather(sky, local, day, this.events.flash, weather.front);
    applyCraterSky(sky, smoke, day);
    // (la Vallée des forges : la nuit y rougeoie)
    applyForgeSky(sky, this.forges.warmth(camera.x, -camera.y));
    // (la Station orbitale : le ciel noir étoilé de l'espace)
    applySpaceSky(sky, this.station?.shown ? 1 : 0);
    // (un parcours aux lanternes : on ne voit qu'à deux ou trois longueurs de kart)
    const thick = inFog(this.challengeMarks) ? 1 : 0;
    this.lanternFog += (thick - this.lanternFog) * (1 - Math.exp(-2.2 * dt));
    const veil = this.lanternFog < 0.002 ? 0 : this.lanternFog;
    veilSky(sky, veil);
    // (un combat de boss la nuit : une lueur dans l'arène, venue en douceur)
    const fighting = this.race instanceof HubBossFight ? 1 : 0;
    this.fightGlow += (fighting - this.fightGlow) * Math.min(1, dt * 1.5);
    setHubLight(sky, this.fightGlow);
    // (le style dessiné, un réglage : la teinte des ombres de l'heure, à chaud)
    updateHubStyle(hour, this.settings.value.drawStyle);
    for (let b = 0; b < weather.biomeParams.length; b++) {
      setHubGround(
        b,
        weather.wet[b],
        weather.cover[b],
        weather.biomeParams[b].coverColor
      );
    }
    this.island.grip = local.grip;
    if (this.events.shake > 0 && this.settings.value.cameraShake) {
      const shake = this.events.shake * QUAKE_SHAKE;
      camera.x += (Math.random() - 0.5) * shake;
      camera.y += (Math.random() - 0.5) * shake;
      camera.z += (Math.random() - 0.5) * shake;
    }
    // (a race's volcano: its rumble, a lava bomb landing close)
    const rumble =
      this.volcano && this.settings.value.cameraShake
        ? this.volcano.shake(this.raceClock(performance.now()), x, y)
        : 0;
    if (rumble > 0) {
      camera.x += (Math.random() - 0.5) * rumble;
      camera.z += (Math.random() - 0.5) * rumble;
    }
    const clouds = this.cloudWeather;
    clouds.clouds = local.clouds;
    clouds.color.copy(local.cloudColor);
    clouds.front = weather.front;
    clouds.day = day;
    clouds.shown = this.station?.shown ? 0 : (1 - smoke) * (1 - veil);
    clouds.windAngle = this.wind.angle;
    clouds.windStrength = this.wind.strength;
    this.sky.update(sky, camera, dt, {
      aurora: local.aurora * sky.night * (1 - veil),
      auroraRed: local.auroraRed,
      auroraHigh: this.weather.auroraOverhead,
      bloodMoon: local.bloodMoon,
      clouds,
    });
    this.wind.update(dt, local.wind, this.clock.total());
    advanceHubTime(dt, hour);
    if (this.debugView) {
      const lights = HUB_TIME.uHubTime.value;
      freezeHubUniforms(hour);
      // (les vues de la circulation : ses feux continuent de changer)
      if (this.debugView.name.startsWith("trafic")) {
        HUB_TIME.uHubTime.value = lights;
      }
    }
    const lush = hubDecalLush(x, y);
    if (this.partyDue && !this.race && !this.paused) {
      this.partyDue = false;
      this.particles.celebrate(x, y, this.player?.h ?? 0);
    }
    this.particles.update(
      dt,
      local,
      camera,
      this.cameraGround,
      this.wind.angle,
      this.wind.strength,
      sky.night,
      day,
      lush * LUSH_FIREFLIES,
      lush > 0 && sky.night > 0 ? this.fireflyLights(x, y) : NO_LIGHTS
    );
    this.lampionHalos?.update(dt, x, y, sky.night);
    // (no rain nor snow in a tunnel, nor under a great hall's roof, nor in the ship)
    this.particles.group.visible =
      this.terrain.inside < 0 &&
      !this.terrain.sheltered(x, y) &&
      !this.burrowed(x, y, this.player?.h ?? 0) &&
      !underVault(x, y, this.player?.h ?? 0) &&
      !this.underRoof(x, y) &&
      !this.inShip(x, y) &&
      !(this.station?.shown ?? false);
    if (this.wisps) {
      this.wisps.update(
        dt,
        local.wind,
        this.wind.angle,
        camera,
        this.cameraGround,
        this.camera ? this.viewAngle(this.camera) : undefined
      );
      this.wisps.group.visible = this.particles.group.visible;
    }
    if (this.rainImpacts) {
      const { rainImpacts, weather: level } = this.settings.value;
      const on =
        this.particles.group.visible &&
        rainImpactsOn(rainImpacts, this.profile.rainImpactsOn, level);
      // (the scene's y: the island's, the other way)
      this.rainImpacts.update(
        dt,
        on ? rainImpactIntensity(local) : 0,
        x,
        -y,
        camera.x,
        camera.y
      );
    }
    this.markers.columnsShown = this.race === null && thick === 0;
    this.markers.update(dt, camera.x, camera.y, this.hole, sky.night);
    if (this.player) {
      this.challengeStarts?.update(
        dt,
        this.player.x,
        this.player.y,
        camera.x,
        -camera.y,
        this.hole,
        sky.night,
        this.challengeMarks !== null || this.race !== null
      );
    }
    // (vu de l'accueil de l'archipel : tout dans la passe lointaine)
    const plots = this.archipel?.home ?? false;
    this.archipel?.update(
      camera.x,
      camera.y,
      this.hole,
      this.profile.landmarkRange
    );
    // (la Station orbitale : tout dessiné la caméra dans son volume, rien sinon)
    this.station?.update(
      camera.x,
      camera.y,
      camera.z,
      performance.now() / 1000
    );
    const apart = this.station?.shown ?? false;
    if (this.decks) {
      this.decks.apartShown = apart;
    }
    if (this.markers) {
      this.markers.apartShown = apart;
      // (dans le rayon du vaisseau : l'iris s'ouvre, le kart passe par le trou)
      this.markers.irisShown = !(
        this.player && this.features?.beaming(this.player)
      );
    }
    if (this.stationPads) {
      this.stationPads.shown = apart;
    }
    this.stationRings?.render(performance.now(), camera.x, camera.y, !apart);
    this.updateVeil();
    this.decks?.update(
      camera.x,
      camera.y,
      plots ? 0 : this.hole,
      undefined,
      this.profile.landmarkRange,
      (level) => this.bowlHides(level)
    );
    this.mothership?.update(
      camera.x,
      camera.y,
      camera.z,
      this.hole,
      this.profile.landmarkRange
    );
    this.rings?.render(
      performance.now(),
      camera.x,
      camera.y,
      this.bowlHides(this.ringsInBowl)
    );
    if (this.player) {
      this.challengeCourses?.update(
        performance.now(),
        this.player.x,
        this.player.y,
        this.challengeMarks,
        this.race || this.challengeMarks ? null : this.questMarks
      );
    }
    const lava = this.lavaView ? this.lavaNow(performance.now()) : null;
    if (lava) {
      this.lavaView?.render(
        lava,
        performance.now(),
        camera.x,
        camera.y,
        this.bowlHides(this.lavaInBowl)
      );
    }
    // (the scene's fog the far haze only, the banks the rest: hub-mist.ts)
    const [near, far] = fogRange(
      Math.max(local.fog * MIST.sceneShare, CRATER_FOG * smoke),
      this.profile.hazeRange
    );
    for (const fog of [this.scene.fog as Fog, this.farScene.fog as Fog]) {
      fog.color.copy(sky.skyHorizon);
      fog.near = MathUtils.lerp(near, LANTERN_FOG[0], veil);
      // (loin d'abord vite, puis de près doucement : une brume qui se ferme)
      fog.far = far * Math.pow(LANTERN_FOG[1] / far, veil);
      this.colosseView?.haze(fog);
      this.archipel?.thin(fog);
    }
    (this.farScene.background as Color).copy(sky.skyHorizon);
    // (the mist: none under the rock, the mine's shade on)
    this.mist?.update(
      dt,
      hour,
      local,
      sky,
      // (the prelude's panorama: no bank under the camera either)
      HUB_LIGHT.uLocalOn.value.w > 0.5 || this.panoramaShot !== null,
      this.cameraGround
    );
    // The kart (a sprite): as bright as a facet facing the sky
    const light = this.kartLight
      .copy(sky.ambient)
      .add(sky.sun.clone().multiplyScalar(Math.max(0, sky.sunDir.z) * 0.7))
      .add(sky.moon.clone().multiplyScalar(Math.max(0, sky.moonDir.z) * 0.7));
    const design = this.player?.design;
    if (design) {
      // (in the mine: out of the sun, by its lanterns' light)
      const at = design.obj?.position;
      const own = this.playerLight.copy(light);
      if (at) {
        this.lamps?.tint(own, at.x, at.y, at.z + KART_MIDDLE);
        craterTint(own, at.x, at.y, at.z + KART_MIDDLE);
      }
      design.material.color.setRGB(
        Math.min(1, Math.max(MIN_KART_LIGHT, own.r * 1.05)),
        Math.min(1, Math.max(MIN_KART_LIGHT, own.g * 1.05)),
        Math.min(1, Math.max(MIN_KART_LIGHT, own.b * 1.05))
      );
    }
  }

  /** The weather's name where the kart is (the next one once the fade is half done) */
  /** The camera in Lava Works' crater (the HUD's weather: its smoke, its heat) */
  private inCrater(): boolean {
    return (this.crater?.view ?? 0) > CRATER_HUD;
  }

  private weatherName(): string {
    const here = this.weather?.here;
    if (!here) {
      return "";
    }
    // (Lava Works' crater: smoky, whatever the island's weather over it)
    if (this.inCrater()) {
      return CRATER_WEATHER.name;
    }
    return (here.fade > 0.5 ? here.next : here.weather).name;
  }

  /**
   * An image comparison's view point (hub-debug-views.ts): the kart there, facing
   * its way, the hour and the weather forced, the hub paused and its wind held.
   * False: no such view, or no place to put the kart. `weather`: another weather
   * forced (HUB_WEATHERS' id: the rain's wet ground compared); `hour`: another hour
   */
  async showDebugView(
    name: string,
    weather?: string,
    hour?: number
  ): Promise<boolean> {
    const view = hubDebugView(name);
    if (!view || !this.player) {
      return false;
    }
    this.setPaused(false);
    // (en l'air au-dessus de la mer, la Station orbitale : posé sur son sol)
    const spot =
      (await this.teleport(view.x, view.y)) ??
      (view.h === undefined
        ? null
        : await this.placeApart(
            view.x,
            view.y,
            view.h,
            hubDebugRotation(view)
          ));
    const player = this.player;
    if (!spot || !player) {
      return false;
    }
    player.rotation = player.prevRotation = hubDebugRotation(view);
    if (view.h !== undefined) {
      player.x = player.prevX = view.x;
      player.y = player.prevY = view.y;
      this.liftTo(view.h);
    }
    this.clock.force(hour ?? view.hour);
    this.clock.weather.set(
      weather && weather in HUB_WEATHERS ? weather : view.weather
    );
    this.debugView = view;
    this.setPaused(true, true);
    return true;
  }

  /** Back to the game from a view point (the clock's hour, the weather, driving) */
  releaseDebugView() {
    if (!this.debugView) {
      return;
    }
    this.debugView = null;
    this.clock.force(null);
    this.clock.weather.set(null);
    this.setPaused(false);
  }

  /** Forces the next / previous weather everywhere (tests), back to the island's after the last */
  cycleWeather(step: number) {
    const schedule = this.weather?.schedule;
    if (!schedule) {
      return;
    }
    const ids = Object.keys(HUB_WEATHERS);
    const index = schedule.forced ? ids.indexOf(schedule.forced) : -1;
    const next = index + step;
    schedule.forced = next < 0 || next >= ids.length ? null : ids[next];
    if (index === -1 && step < 0) {
      schedule.forced = ids.at(-1);
    }
    // (kept by the clock: the island built again keeps it, an online host gives it)
    this.clock.weather.set(schedule.forced);
    this.weather.snap();
    this.hudAt = 0;
  }

  /**
   * An online party: this kart's state to the others (where its sprite is drawn, its
   * foot's height, its view's turn, drifting, hidden), not in a race on the island
   */
  private publishKart(now: number) {
    const player = this.player;
    const obj = player?.design?.obj;
    const race = this.race;
    // (a race alone: nobody sees it; a race together: its progress with it)
    if (!obj || (race && !this.online) || !this.multi.active()) {
      return;
    }
    let flags = 0;
    if (player.status === RacerStatus.drifting) {
      if (player.driftDirection === RotateDirection.left) {
        flags |= KART_FLAGS.driftLeft;
      } else if (player.driftDirection === RotateDirection.right) {
        flags |= KART_FLAGS.driftRight;
      }
    }
    if (!obj.visible) {
      flags |= KART_FLAGS.hidden;
    }
    if (player.bonus > 1) {
      flags |= KART_FLAGS.boost;
    }
    if (this.kartSky.flying) {
      flags |= KART_FLAGS.fly;
    } else if (player.glideVz !== null) {
      flags |= KART_FLAGS.glide;
    }
    const barrel = player.figure > 0 && player.figureRoll;
    if (barrel) {
      flags |= KART_FLAGS.barrel;
    }
    if (player.airborne) {
      flags |= KART_FLAGS.air;
    }
    if (this.shrinking.shrink.active) {
      flags |= KART_FLAGS.small;
    }
    if (this.lantern.lit) {
      flags |= KART_FLAGS.lantern;
    }
    if (this.obsidian.wheels.on) {
      flags |= KART_FLAGS.lava;
    }
    // (on a marked wall: where it is on the map, the others lay it on it)
    const climbing = this.kartClimb.on;
    if (climbing) {
      flags |= KART_FLAGS.climb;
    }
    this.multi.publish(
      now,
      climbing ? player.x : obj.position.x,
      climbing ? player.y : -obj.position.y,
      climbing ? player.h : obj.position.z - player.zBeforeJump,
      player.rotation,
      player.speed,
      barrel ? figureTurn(player) : this.viewTurn,
      flags,
      // (la course d'après est déjà donnée : celle-ci ne compte plus)
      race && this.online && !this.outrun(this.online)
        ? [race.progressOf(player), player.finishTime ?? -1]
        : undefined
    );
  }

  /** An online party's other karts drawn (none in a race on the island) */
  private renderRemotes(now: number) {
    const multi = this.multi;
    if (!multi.active() || !this.scene || !this.camera) {
      if (this.remotes) {
        this.remotes.dispose();
        this.remotes = null;
        this.remotesOf = null;
      }
      return;
    }
    if (!this.remotes) {
      this.remotes = new HubRemoteKarts(
        this.scene,
        this.racerService,
        (look) => this.lookDriver(look),
        (id) => multi.buffer(id),
        (id) => multi.colorOf(id),
        (id, at) => multi.emoteOf(id, at),
        kart3dLookOf,
        () => this.driftFx,
        (x, y) =>
          !deepSeenFromIsland(x, y) && (this.terrain?.isSea(x, y) ?? false),
        (kart, x, y, z) => this.kartClimb.layRemote(kart, x, y, z),
        (x, y, z, rotation, flags) => this.remoteTilt(x, y, z, rotation, flags)
      );
    }
    const others = multi.others();
    if (others !== this.remotesOf) {
      this.remotesOf = others;
      this.remotes.sync(others);
    }
    const cameraRotation = Number.isNaN(this.cameraYaw)
      ? this.player.rotation + (this.controls.lookingBack ? 180 : 0)
      : this.cameraYaw;
    this.remotes.render(
      now,
      cameraRotation,
      this.camera,
      this.kartLight,
      this.ticks,
      !!this.race
    );
    // (this player's emote over its own kart: its reminder)
    const obj = this.player?.design?.obj;
    this.remotes.renderOwn(
      obj?.visible && !this.race ? obj.position : null,
      multi.myEmote(),
      now,
      this.camera
    );
  }

  /** Where another player of an online party is: its zone name ("" unknown) */
  biomeOfPlayer(buffer: KartBuffer): string {
    const island = this.island;
    const at = {} as KartSample;
    if (!island || !buffer.sample(performance.now(), at)) {
      return "";
    }
    // (sur une des îles construites : son nom, connu de l'archipel)
    const plot = plotNear(at.x, at.y, this.archipel?.count ?? 0, PIER_REACH);
    if (plot >= 0) {
      return this.plotName?.(plot) ?? "";
    }
    const deep = deepSeenFromIsland(at.x, at.y);
    if (deep) {
      return deepZoneName(deep.zone, this.i18n.language() === "en");
    }
    return island.inside(at.x, at.y) ? this.zoneName(island, at.x, at.y) : "";
  }

  /** The roofed places of the island (their box, their name), read once per island */
  private roofed: {
    island: Island;
    places: [number, number, number, number, string][];
  } | null = null;

  /**
   * The great halls under a roof holding a race's site (island.json `halls`: the toxic
   * lab's bunker and its underground, the robot factory's hall), and the approaches
   * named after a site (island.json `siteBoxes`: the lab's entrance ramp): their box
   * and the site's name, the HUD's zone name inside (not the biome's, « Ville »)
   */
  private roofedPlaces(
    island: Island
  ): [number, number, number, number, string][] {
    if (this.roofed?.island !== island) {
      const places: [number, number, number, number, string][] = [];
      for (const [x0, y0, x1, y1] of island.info.halls ?? []) {
        const site = island.info.sites.find(
          (s) =>
            s.kind === "race" &&
            s.x >= x0 &&
            s.x <= x1 &&
            s.y >= y0 &&
            s.y <= y1
        );
        if (site) {
          places.push([x0, y0, x1, y1, site.name]);
        }
      }
      // (les abords nommés d'un site : la rampe de l'entrée du labo)
      for (const [x0, y0, x1, y1, id] of island.info.siteBoxes ?? []) {
        const site = island.info.sites.find((s) => s.id === id);
        if (site) {
          places.push([x0, y0, x1, y1, site.name]);
        }
      }
      this.roofed = { island, places };
    }
    return this.roofed.places;
  }

  /**
   * A point's zone name, as the HUD shows it: the map's named area there (the first
   * island's « Plaine de Tharsis »...), else its biome's name
   */
  private zoneName(island: Island, x: number, y: number): string {
    // (in the ship in the air: its race's name)
    if (this.inShip(x, y)) {
      return (
        island.info.sites.find((s) => s.id === "alien-ship")?.name ??
        "Vaisseau alien"
      );
    }
    if (this.inStation(x, y)) {
      return (
        island.info.sites.find((s) => s.id === "orbital-station")?.name ??
        "Station orbitale"
      );
    }
    const roofed = this.roofedPlaces(island).find(
      ([x0, y0, x1, y1]) => x >= x0 && x <= x1 && y >= y0 && y <= y1
    );
    if (roofed) {
      return roofed[4];
    }
    const biome = island.biomeAt(x, y);
    return island.info.id === "island1"
      ? islandAreaNames().at(x, y, biome)
      : biome.name;
  }

  /**
   * How far the player's kart is from a site's entrance (map px, as the crow
   * flies; null: no such site, no island)
   */
  distanceToSite(id: string): number | null {
    const site =
      PLOTS.find((plot) => plot.id === id) ??
      this.island?.info.sites.find((s) => s.id === id);
    // (au grand fond : depuis la mer de son passage)
    const from = this.position();
    if (!site || !from) {
      return null;
    }
    return Math.hypot(site.x - from.x, site.y - from.y);
  }

  /** Another player's driver as it looks (its stats don't matter here) */
  private lookDriver(look: KartLook): Driver {
    const drivers = this.drivers.drivers();
    const base =
      drivers.find((driver) => driver.id === look.driver) ?? drivers[0];
    // (its parts too: its weight in the bumps, its kart driven by the host's AI)
    return new Driver({ ...base, stats: lookStats(base.stats, look) });
  }

  /**
   * The island's renderer (WebGPURenderer: on WebGPU, or on its WebGL 2 backend where
   * WebGPU is missing, the setting or the debug flag `nodes` asks it), initialised,
   * and the island's TSL materials installed (three/webgpu and hub/tsl loaded on
   * demand)
   */
  private async prepareNodeRenderer(plan: HubNodePlan, left: () => boolean) {
    const [{ renderer, used, webgpu }, tsl] = await Promise.all([
      createRenderer({
        choice: plan.choice,
        forceWebGL: plan.forceWebGL,
        alpha: false,
        // (the edges smoothed: the display's option)
        antialias: this.settings.value.antialias,
        powerPreference: "high-performance",
        // (a stencil: the trapdoors' pits drawn through their openings, castle-traps.ts)
        stencil: true,
        // (the GPU's time: only for the debug's measures, hubDebug.perf)
        trackTimestamp:
          globalThis.sessionStorage?.getItem(HUB_PERF_KEY) === "1",
        onDeviceLost: () => this.restartRenderer(renderer),
      }),
      import("./tsl"),
    ]);
    if (left()) {
      renderer.dispose();
      return;
    }
    tsl.installHubNodeMaterials();
    this.compileWatch.attach(renderer);
    // (nothing compiled let go while the island lives: compiled again at once otherwise)
    keepCompiled(renderer);
    this.nodeRenderer = renderer;
    this.webgpu = webgpu;
    this.motionBlur?.dispose();
    // (the island's tone, linear, before its targets are made like the screen)
    renderer.outputColorSpace = LinearSRGBColorSpace;
    this.motionBlur = new MotionBlur(webgpu, renderer);
    this.nodeFrames = 0;
    this.finished?.dispose();
    this.finished = showsUnfinishedFrames()
      ? FinishedFrames.of(renderer)
      : null;
    console.info(`Île : rendu ${used}`);
  }

  /**
   * The points drawn as sprites (WebGPU draws them 1 px wide); again now and then
   * (new particles, a race's)
   */
  private adaptForNodes() {
    for (const root of [this.scene, this.farScene]) {
      if (root && this.webgpu) {
        adaptPointsForWebGPU(root, this.webgpu);
      }
    }
  }

  /**
   * WebGPU's device lost (a driver's reset, the GPU taken away, while loading too):
   * the island built again where the kart was, a discreet word said. On WebGPU again
   * the first time (Safari takes it back for want of memory, then gives it anew); lost
   * again soon after: on the WebGL 2 backend, until the page is reloaded
   */
  private restartRenderer(lost: unknown) {
    const { container, started } = this;
    if (
      !this.running ||
      !container ||
      !started ||
      (this.renderer !== lost && this.nodeRenderer !== lost)
    ) {
      return;
    }
    this.deviceLost ||= noteLost();
    this.lowMemory = true;
    rememberLowMemory();
    const driver = this.player?.driver ?? started.driver;
    const at = this.position() ?? started.at;
    this.stop();
    // (perdue pendant le chargement : il vient d'échouer, l'écran d'erreur ôté)
    this.error.set(null);
    this.loading.set(true);
    this.loadProgress.set({ value: 0, step: "Préparation du rendu" });
    const turn = this.startTurn;
    // (le temps pour le navigateur de rendre la mémoire)
    setTimeout(async () => {
      if (!this.deviceLost && this.settings.value.renderer !== "webgl2") {
        // (à plusieurs, la page rechargée quitterait la partie)
        const alone = !this.multi.active();
        const given = await deviceBack(alone ? RELOAD_PATIENCE : LOST_PATIENCE);
        if (!given && alone && turn === this.startTurn && leaveReturn(at)) {
          globalThis.location.reload();
          return;
        }
      }
      if (turn !== this.startTurn) {
        return;
      }
      this.rendererNotice.set(
        this.deviceLost
          ? "Rendu WebGPU perdu : l'île repasse en WebGL 2"
          : "Rendu perdu : l'île a été rechargée"
      );
      // (lu une fois l'île revenue : le chargement dure plus que lui)
      void this.start(container, driver, at).then(() =>
        setTimeout(() => this.rendererNotice.set(null), NOTICE_TIME)
      );
    }, LOST_WAIT);
  }

  /**
   * The creatures' seeds of these feet (world: x, -y), as the discovery reads them
   * (the console's hubDebug.seeds: WebGPU and WebGL 2 compared)
   */
  async debugSeeds(
    feet: readonly (readonly [number, number])[]
  ): Promise<number[]> {
    const renderer = this.renderer;
    if (!renderer) {
      return [];
    }
    this.faunaSeeds ??= new FaunaSeedReader();
    const reader = this.faunaSeeds;
    return Promise.all(feet.map(([x, y]) => reader.seedOf(renderer, x, y)));
  }

  /** Où en est la musique de l'île (hubDebug.music) */
  debugMusic() {
    return this.music.snapshot();
  }

  /** What was compiled while playing (hubDebug.compiles) */
  debugCompiles() {
    return this.compileWatch.read();
  }

  /** A circuit's race of the island launched at once (hubDebug.race) */
  /**
   * The clock put on an hour where one stands, the time going on from it (frozen:
   * held there; null: the clock's own again)
   */
  debugHour(hour: number | null, frozen = false): string {
    if (hour === null) {
      this.clock.force(null);
      return "heure : l'horloge reprend";
    }
    if (frozen) {
      this.clock.force(hour);
      return `heure : ${hour} h (bloquée)`;
    }
    this.clock.force(null);
    // (forward to that hour: the days never go back, the weathers follow them)
    this.clock.shift((((hour - this.clock.hour()) % 24) + 24) % 24);
    return `heure : ${hour} h (le temps continue)`;
  }

  /**
   * The heat haze's strength this frame: the lava's heat round the camera (read every
   * few frames), the setting on, not on a phone's profile; forced from the console
   */
  /**
   * Les contours du style dessiné (étape 3e) cette image : le réglage, et pas forcés
   * éteints (hubDebug.outlines)
   */
  private outlinesOn(): boolean {
    const settings = this.settings.value;
    return outlinesDrawn(
      outlinesSetting(
        settings.drawStyle,
        settings.drawOutlines,
        this.profile.outlinesOn
      ),
      this.outlinesForced
    );
  }

  /**
   * Les contours forcés (hubDebug.outlines) : null le réglage, true / false allumés ou
   * éteints, "copy" la cible et la passe sans les traits (la mesure de la variante A :
   * l'image toujours recopiée)
   */
  private outlinesForced: boolean | "copy" | null = null;

  /** Le niveau d'ombres au sol forcé (hubDebug.shadows ; null : le réglage) */
  private shadowsForced: "off" | "contact" | "sun" | null = null;

  /** Les ombres au sol cette image : le niveau (réglage ou profil), la lumière, le style */
  private tickShadows(x: number, y: number) {
    const shadows = this.shadows;
    if (!shadows) {
      return;
    }
    const settings = this.settings.value;
    const level =
      this.shadowsForced ??
      shadowLevel(settings.groundShadows, this.profile.shadows);
    const L = HUB_LIGHT;
    shadows.tick(
      level,
      x,
      y,
      L.uSunDir.value,
      L.uMoonDir.value,
      this.renderer ?? null,
      this.shadowCover(x, y)
    );
    // (les karts et leurs pilotes, éclairés par les lumières de three : chacun l'ombre
    // à sa place, lue par HubKartLights à chaque kart dessiné)
    this.kartLights?.setShadeSource(this.kartShadeAt);
  }

  /**
   * La circulation de la ville cette image : elle suit la caméra, évite le kart, ceux
   * de la partie en ligne et les passants ; aucune voiture pendant une course, un défi,
   * une arène ou un combat, ni dans les vues de comparaison (mais les siennes)
   */
  private driveTraffic(live: number, x: number, y: number) {
    const traffic = this.traffic;
    const player = this.player;
    if (!traffic || !player) {
      return;
    }
    const own = this.debugView?.name.startsWith("trafic") ?? false;
    const open =
      this.race === null &&
      this.challengeMarks === null &&
      (this.debugView === null || own);
    if (this.race !== null || (this.debugView !== null && !own)) {
      traffic.clear();
      return;
    }
    const things = this.trafficThings;
    things.length = 0;
    things.push({ x, y, r: 4 });
    for (const racer of this.remotes?.kartRacers() ?? []) {
      things.push({ x: racer.x, y: racer.y, r: 4 });
    }
    this.challengeCourses?.passers.shown(things);
    const facing = this.camera.getWorldDirection(this.trafficWay);
    const flat = Math.hypot(facing.x, facing.y) || 1;
    traffic.update(
      own ? 1 / 60 : Math.min(0.1, live / 1000),
      HUB_TIME.uHubTime.value,
      { x, y, dx: facing.x / flat, dy: -facing.y / flat },
      things,
      open
    );
  }

  private readonly trafficWay = new Vector3();

  /**
   * Une voiture touchée : le kart repoussé doucement et ralenti, un coup de klaxon de
   * temps en temps. En ligne, chacun a ses voitures : elles ne touchent personne
   */
  private trafficContact(player: Racer, now: number) {
    const traffic = this.traffic;
    if (!traffic || this.multi.active()) {
      return;
    }
    const kart: TrafficKart = {
      x: player.x,
      y: player.y,
      // (sur un pont aussi : les voitures de la rue passent dessous)
      above: Math.max(
        0,
        player.h - (this.island?.heightAt(player.x, player.y) ?? player.h)
      ),
      dx: Math.sin(player.angle) * Math.sign(player.speed),
      dy: Math.cos(player.angle) * Math.sign(player.speed),
      move: (dx, dy) => {
        if (this.racerService.blocked(player, player.x + dx, player.y + dy)) {
          return false;
        }
        player.x += dx;
        player.y += dy;
        return true;
      },
      slow: (keep) => {
        player.speed *= keep;
        player.accelerationLevel *= keep;
      },
    };
    const hit = traffic.contact(PHYSICS_STEP / 1000, kart);
    if (hit && now - this.honkedAt > HONK_GAP) {
      this.honkedAt = now;
      this.playGame("lieu-klaxon");
    }
    if (hit && this.kartSounds.hit()) {
      this.playGame("kart-karts", 0.7);
    }
  }

  /** Les véhicules de la ville (hubDebug.traffic) */
  debugTraffic(): string {
    return (
      this.traffic?.describe() ?? "aucune circulation (traffic.json manque)"
    );
  }

  /** L'ombre au sol en un point (carte), pour les karts (HubKartLights) */
  private readonly kartShadeAt = (x: number, y: number, z: number) =>
    this.shadows?.shadeAt(x, y, z) ?? 0;

  /**
   * 0..1 : le kart sous un plafond, où le soleil n'entre pas (le tube d'un tunnel ou
   * d'une galerie — celles du prélude —, une halle : le bunker du labo, la caverne de la mine, l'usine ;
   * le cratère de Lava Works) : les ombres du soleil s'y effacent (hub-shadows.ts)
   */
  private shadowCover(x: number, y: number): number {
    const terrain = this.terrain;
    if (
      // (de l'avion : trop vite, trop haut pour les redessiner)
      this.guide.tour.high ||
      (terrain && (terrain.inside >= 0 || terrain.sheltered(x, y))) ||
      this.underRoof(x, y) ||
      underVault(x, y, this.player?.h ?? 0) ||
      this.inShip(x, y)
    ) {
      return 1;
    }
    const z = this.player?.design?.obj?.position.z ?? 0;
    return Math.min(1, Math.max(0, craterAt(x, -y, z)));
  }

  /** Les ombres au sol forcées (hubDebug.shadows ; null : le réglage) */
  debugShadows(level: "off" | "contact" | "sun" | null): string {
    this.shadowsForced = level;
    return `ombres : ${level ?? "celles du réglage"} ; ${this.shadows?.describe() ?? "aucune"} ; ${this.kartLights?.describe() ?? ""}`;
  }

  /** Les contours forcés (hubDebug.outlines ; null : le réglage) */
  debugOutlines(mode: boolean | "copy" | null): string {
    this.outlinesForced = mode;
    if (this.motionBlur) {
      this.motionBlur.forceTarget = mode === "copy";
    }
    const state = this.motionBlur?.outlineState() ?? "pas de passe";
    return mode === null
      ? `contours : ceux du réglage (style dessiné) ; ${state}`
      : mode === "copy"
        ? "contours : éteints, l'image recopiée par la passe (variante A)"
        : `contours forcés : ${mode ? "allumés" : "éteints"}`;
  }

  private hazeAmount(island: Island | null, delta: number): number {
    if (this.hazeForced !== null) {
      return this.hazeForced;
    }
    const settings = this.settings.value;
    const phone = this.profile.id === "phone";
    if (!settings.heatHaze || phone || !island || this.paused) {
      this.heat.reset();
      return 0;
    }
    const camera = this.camera.position;
    const heat = this.heat.update(delta, () =>
      lavaHeat(
        {
          cell: island.info.cell,
          lava: (i, j) => (island.pointAttr(i, j) & ATTR_LAVA) !== 0,
          height: (i, j) => island.pointHeight(i, j),
        },
        camera.x,
        -camera.y,
        camera.z
      )
    );
    return heatHazeAmount(settings, heat, phone, prefersReducedMotion());
  }

  /** The heat haze forced (0..1; null: the lava's again) */
  /** Le style dessiné allumé ou éteint (le réglage) */
  debugStyle(on: boolean, palette = true, ground = true, water = true): string {
    this.settings.update({ drawStyle: !!on });
    // (sans la palette : l'étape 3a seule ; sans le sol calmé : 3a et 3b seules ;
    // sans l'eau : 3a, 3b et 3c)
    applyHubPalettes(undefined, !palette);
    setHubGroundCalm(ground);
    showWaterStyle(water);
    const without = [
      palette ? "" : "la palette",
      ground ? "" : "le sol calmé",
      water ? "" : "l'eau",
    ].filter(Boolean);
    return `style dessiné : ${on ? "allumé" : "éteint"}${
      on && without.length > 0 ? ` (sans ${without.join(" ni ")})` : ""
    }`;
  }

  debugHaze(amount: number | null): string {
    this.hazeForced =
      amount === null ? null : Math.max(0, Math.min(1, Number(amount) || 0));
    return this.hazeForced === null
      ? "flou de chaleur : celui de la lave"
      : `flou de chaleur forcé : ${this.hazeForced}`;
  }

  /**
   * Un animal rare montré (hubDebug.rare) : son heure (l'horloge avancée, elle
   * continue) et sa météo forcées, le kart posé près de sa place du jour, face à lui,
   * l'animal de retour tout de suite
   */
  async debugRare(id: string): Promise<string> {
    const animal = this.rares.find((r) => r.animal.kind.species === id)?.animal;
    if (!animal) {
      return `animal rare inconnu ; au choix : ${this.rares.map((r) => r.animal.kind.species).join(", ") || "aucun sur cette île"}`;
    }
    const { hours, show } = animal.kind;
    const hour = this.clock.hour();
    if (!inHours(hours, hour)) {
      this.clock.force(null);
      this.clock.shift((((show.hour - hour) % 24) + 24) % 24);
    }
    this.clock.weather.set(show.weather);
    animal.callBack();
    const spot = animal.spotAt(this.clock.total());
    if (!spot) {
      return "aucune place pour lui";
    }
    // (the kart on its outer side, a little round: its front, map px, a prop's +y
    // turned, (-sin, -cos), toward its place's middle; seen three-quarters)
    const turn = (spot[2] * Math.PI) / 180 + (show.turn ?? 0.7);
    const there = {
      x: spot[0] + Math.sin(turn) * show.from,
      y: spot[1] + Math.cos(turn) * show.from,
    };
    await this.island?.ensureAround(there.x, there.y, 2200);
    const wet = !!this.island?.isWater(there.x, there.y);
    // (au large : aucune terre où se poser, le kart directement sur l'eau)
    const at = wet ? there : await this.teleport(there.x, there.y);
    const player = this.player;
    if (!at || !player || this.race) {
      return "téléportation impossible";
    }
    if (wet) {
      // (il vit dans l'eau : le kart amphibie à l'essai, posé près de lui)
      this.debugFloats = true;
      player.speed = 0;
      player.accelerationLevel = 0;
      player.x = player.prevX = at.x;
      player.y = player.prevY = at.y;
    }
    const dx = spot[0] - at.x;
    const dy = -(spot[1] - at.y);
    player.rotation = player.prevRotation =
      ((((Math.atan2(dy, dx) * 180) / Math.PI + 90) % 360) + 360) % 360;
    return `${id} : ${show.weather}, près de (${spot[0]}, ${spot[1]})`;
  }

  /** A weather forced where one stands (null: the island's own again) */
  debugWeather(weather: string | null): string {
    if (weather !== null && !(weather in HUB_WEATHERS)) {
      return `météo inconnue ; au choix : ${Object.keys(HUB_WEATHERS).join(", ")}`;
    }
    this.clock.weather.set(weather);
    return weather === null ? "météo : celle de l'île" : `météo : ${weather}`;
  }

  debugRace(id: string): Promise<boolean> {
    // (the circuit's own number of laps, as from its pad: Lava Works' 2)
    const laps = CIRCUITS.find((c) => c.id === id)?.laps ?? RACE_RULES.laps;
    return this.startRace(id, { ...RACE_RULES, laps });
  }

  debugArena(id: string, game: string): Promise<boolean> {
    const known = [
      "battle",
      "survival",
      "bomb",
      "virus",
      "zone",
      "flag",
      "paint",
      "destruction",
    ];
    const chosen = (known.includes(game) ? game : "battle") as ArenaGame;
    // (the arena menu's defaults: 3 hearts, 3 minutes (the Peinture: 2), 7 rivals,
    // normal objects)
    const items = ["battle", "virus", "zone", "flag", "paint"].includes(chosen);
    return this.startBattle(id, {
      mode: GameMode.arena,
      laps: null,
      items,
      difficulty:
        chosen === "destruction" ? Difficulty.cc200 : Difficulty.cc100,
      opponents: 7,
      countdown: true,
      aiSkill: 0.92,
      battle: {
        game: chosen,
        hearts: 3,
        duration:
          chosen === "bomb" || chosen === "destruction"
            ? 0
            : chosen === "paint"
              ? 120_000
              : 180_000,
        crazy: false,
      },
    });
  }

  /** A boss fight's introduction card shown (before its countdown, not on a retry) */
  readonly bossIntro = signal(false);

  /**
   * A boss's fight launched at once, unlocked or not (hubDebug.boss); its arena not on
   * the island yet (Wukong's before island.json has it): one of DEBUG_ARENA_RADIUS
   * round where the kart is (its middle ahead of it) or round (x, y), the kart on its
   * start, its perches made (wukong.ts fallbackPerches) — for the debug only
   */
  debugBoss(id: string, x?: number, y?: number): Promise<boolean> {
    const info = bossInfo(id);
    const player = this.player;
    if (
      info &&
      player &&
      !this.race &&
      !this.bossArenas.some((arena) => arena.id === id)
    ) {
      const radius = DEBUG_ARENA_RADIUS;
      const a = (player.rotation * Math.PI) / 180;
      const at = x !== undefined && y !== undefined;
      return this.startBoss(id, true, {
        id: info.id,
        name: info.place,
        zone: info.zone,
        // (the karts head to (sin, cos) of their angle: the middle ahead)
        x: at ? x : player.x + Math.sin(a) * radius * 0.75,
        y: at ? y : player.y + Math.cos(a) * radius * 0.75,
        radius,
        direction: at ? 0 : player.rotation,
      });
    }
    return this.startBoss(id);
  }

  /** The boss fought put at the start of its phase `phase` (1..: hubDebug.bossPhase) */
  debugBossPhase(phase: number, hp?: number): string {
    const foe = this.bossFight()?.foe;
    if (!(
      foe instanceof Wukong ||
      foe instanceof SandSerpent ||
      foe instanceof Bourbeux ||
      foe instanceof Kraken ||
      foe instanceof Aigle ||
      foe instanceof RoiChampignon ||
      foe instanceof Colosse ||
      foe instanceof TitanLave ||
      foe instanceof Capitaine ||
      foe instanceof DjNeon ||
      foe instanceof Moissonneuse ||
      foe instanceof Carpe ||
      foe instanceof Guardian ||
      foe instanceof AzureDragon
    )) {
      return "pas de boss";
    }
    const share =
      phase <= 1 ? 1 : (foe.notches[Math.min(phase, foe.phases) - 2] ?? 1);
    const full = Math.max(1, Math.round(share * foe.maxHp));
    // (`hp` : moins que la phase entière, pour voir la fin d'un combat)
    foe.hp = Math.max(1, Math.min(full, hp ?? full));
    if (
      foe instanceof AzureDragon ||
      foe instanceof RoiChampignon ||
      foe instanceof Colosse ||
      foe instanceof TitanLave ||
      foe instanceof Capitaine ||
      foe instanceof DjNeon ||
      foe instanceof Moissonneuse ||
      foe instanceof Carpe
    ) {
      foe.restart();
    }
    // (and the player's hearts back)
    const fight = this.bossFight();
    if (fight && !fight.outcome) {
      fight.playerHp = fight.playerMaxHp;
    }
    return `phase ${foe.phase + 1} : ${foe.hp} PV`;
  }

  /** What the boss fought does now (hubDebug.bossState) */
  debugBossState(): string {
    const foe = this.bossFight()?.foe;
    if (foe instanceof Wukong) {
      // (phase 4: each of him, the true one marked; the ground's dangers)
      const bodies = foe.bodies.map(
        (body) =>
          (body.real ? "*" : "") +
          body.state +
          (body.state === "cast" ? `(${body.spell})` : "")
      );
      const risen = foe.spikes.filter((one) => one.risen).length;
      return (
        bodies.join(" / ") +
        ` · braises ${foe.burns.length} · pics ${foe.spikes.length}` +
        (risen > 0 ? " (dressés)" : "") +
        ` · rochers ${foe.boulders.length} · éclairs ${foe.bolts.length}`
      );
    }
    if (foe instanceof Kraken) {
      const eye = foe.weak(foe.clock) ? "œil ouvert" : "œil fermé";
      const air = foe.deep ? ` · air ${Math.round(foe.air * 100)} %` : "";
      return `phase ${foe.phase + 1} · ${foe.state} · ${eye} · ${foe.hp} PV · joueur ${this.bossFight()?.playerHp ?? 0}${air}`;
    }
    if (foe instanceof Guardian) {
      // (the prelude's guardian: its move, where it is, both healths)
      return `${foe.state} · ${Math.round(foe.x)}, ${Math.round(foe.y)} · ${foe.hp} PV · joueur ${this.bossFight()?.playerHp ?? 0}`;
    }
    if (foe instanceof Aigle) {
      return `${foe.state} · ${Math.round(foe.x)}, ${Math.round(foe.y)}, ${Math.round(foe.z)} · ${foe.hp} PV · joueur ${this.bossFight()?.playerHp ?? 0} · pierres ${foe.stones.length}`;
    }
    if (foe instanceof Colosse) {
      return `${colosseState(foe)} · joueur ${this.bossFight()?.playerHp ?? 0}`;
    }
    if (foe instanceof Moissonneuse) {
      return `${harvestState(foe)} · joueur ${this.bossFight()?.playerHp ?? 0}`;
    }
    if (foe instanceof RoiChampignon) {
      // (chaque roi, le vrai marqué d'une étoile)
      const kings = foe.kings
        .map(
          (one) =>
            `${one.real ? "*" : ""}${one.pose} ${Math.round(one.x)}, ${Math.round(one.y)}`
        )
        .join(" / ");
      return `phase ${foe.phase + 1} · ${foe.state} · ${kings} · ${foe.hp} PV · joueur ${this.bossFight()?.playerHp ?? 0} · nuages ${foe.clouds.list.length}`;
    }
    if (foe instanceof Capitaine) {
      const { s, t } = foe.deck;
      return `phase ${foe.phase + 1} · ${foe.state} · ${Math.round(foe.x)}, ${Math.round(foe.y)} (navire ${Math.round(s)}, ${Math.round(t)}) · ${foe.hp} PV · joueur ${this.bossFight()?.playerHp ?? 0} · barils ${foe.barrels.length} · marins ${foe.crew.length} · grille ${foe.shut ? "fermée" : "ouverte"}`;
    }
    if (foe instanceof DjNeon) {
      const plugs = foe.speakers.filter((one) => one.plug).length;
      const mute = foe.speakers.filter((one) => one.mute).length;
      return `phase ${foe.phase + 1} · ${foe.state} · ${Math.round(foe.x)}, ${Math.round(foe.y)} · ${foe.hp} PV · joueur ${this.bossFight()?.playerHp ?? 0} · temps ${foe.beat.at(foe.clockNow).toFixed(1)} à ${foe.beat.bpm} · rythme ${foe.groove}/${foe.needed} · prises ${plugs}, muettes ${mute}`;
    }
    if (foe instanceof Carpe) {
      const { x, y, z } = foe.head;
      return `phase ${foe.phase + 1} · ${foe.state}${foe.state === "sky" ? " " + foe.step : ""} · ${Math.round(x)}, ${Math.round(y)}, ${Math.round(z)} · ${foe.hp} PV · joueur ${this.bossFight()?.playerHp ?? 0} · écailles ${foe.scales.length} · bulles ${foe.bubbles.length}${foe.trap ? " · pris" : ""}`;
    }
    if (foe instanceof TitanLave) {
      const hands = foe.fists
        .map((one) => `${one.state} ${Math.round(one.x)}, ${Math.round(one.y)}`)
        .join(" / ");
      return `phase ${foe.phase + 1} · ${foe.state} · ${hands} · ${foe.hp} PV · joueur ${this.bossFight()?.playerHp ?? 0} · lave ${Math.round(foe.level(foe.clockNow))} · corniche ${Math.round(foe.run)}, front ${Math.round(foe.front)}`;
    }
    if (foe instanceof Bourbeux) {
      const out = foe.bubbles
        .map(
          (one) => ` · ${one.real ? "sort en" : "leurre en"} ${one.x}, ${one.y}`
        )
        .join("");
      const pieces = foe.swarm.pieces
        .map(
          (one) => ` · ×${one.worth} ${Math.round(one.x)}, ${Math.round(one.y)}`
        )
        .join("");
      const { whirl } = foe.flood;
      const spin = whirl
        ? ` · tourbillon ${Math.round(whirl.x)}, ${Math.round(whirl.y)}`
        : "";
      return `${foe.state} · ${Math.round(foe.x)}, ${Math.round(foe.y)} · ${foe.hp} PV · joueur ${this.bossFight()?.playerHp ?? 0}${out}${pieces}${spin}`;
    }
    if (foe instanceof AzureDragon) {
      // (les coups qui viennent : leur sorte, leurs rails, dans combien de ms)
      const next = foe.hazards
        .filter((one) => one.to > foe.clock)
        .slice(0, 5)
        .map(
          (one) =>
            ` · ${one.kind} ${one.rails.join("")} dans ${Math.round(one.from - foe.clock)}`
        )
        .join("");
      return `phase ${foe.phase + 1} · ${foe.hp} PV · joueur ${this.bossFight()?.playerHp ?? 0} · rail ${foe.rider.rail} · fusées ${foe.rockets} · gongs ${foe.gongs}${next}`;
    }
    return foe instanceof SandSerpent ? foe.state : "pas de boss";
  }

  // ---- The bosses (boss/: their arenas, their fights) ----

  /** The garage's accessory (its defence: the boss fights' health points) */
  setGadget(gadget: string) {
    this.gadget = gadget;
  }

  // ---- The prelude (prelude/: its mentor, its flyover) ----

  /** The prelude as prelude.service.ts has it now (its start, its mentor's lines...) */
  setPrelude(prelude: HubPrelude) {
    this.prelude = prelude;
  }

  /**
   * The belvedere's shot (out of the prelude's tunnel, high on its ledge): the kart
   * stopped, the camera up over the ledge a moment, looking north toward the village
   * then round and down on the hamlet at the ledge's foot, back behind the kart,
   * BELVEDERE_TIME ms; no
   * flight over the island. Done when it is over (or the island left)
   */
  playPanorama(at: { x: number; y: number; z?: number }): Promise<void> {
    if (!this.player || !this.island || this.race || this.panoramaShot) {
      return Promise.resolve();
    }
    this.setPaused(true, true);
    return new Promise<void>((resolve) => {
      this.panoramaShot = {
        start: performance.now(),
        at,
        resolve: () => {
          this.panoramaShot = null;
          this.setPaused(false);
          resolve();
        },
      };
    });
  }

  /** Destruction : le kart suivi, la caméra qui passe de l'un à l'autre (NaN : posée) */
  private readonly spectated = { yaw: Number.NaN, x: 0, y: 0, z: 0 };

  /** La partie de Destruction jouée au stade (null : aucune) */
  private derby(): DestructionMode | null {
    const race = this.race;
    return race instanceof HubBattle &&
      race.arena.id === STADIUM_ID &&
      race.game instanceof DestructionMode
      ? race.game
      : null;
  }

  /** Le joueur hors course termine la manche (le bouton) */
  endArenaRound() {
    const race = this.race;
    if (race instanceof HubBattle && !this.paused) {
      race.game?.skip?.(this.raceClock(performance.now()));
    }
  }

  /** Le joueur hors course suit un autre kart : le précédent (-1), le suivant (1) */
  watchArenaKart(step: -1 | 1) {
    const race = this.race;
    if (race instanceof HubBattle) {
      race.game?.watchOther?.(step, this.raceClock(performance.now()));
    }
  }

  /** La caméra derrière le kart que le jeu d'arène suit (faux : celle du joueur) */
  private spectate(alpha: number, delta: number, frame: number): boolean {
    const race = this.race;
    const seen =
      race instanceof HubBattle && !this.raceResult()
        ? race.game?.watched?.(this.raceClock(frame))
        : null;
    const eye = this.spectated;
    if (!seen || !this.camera) {
      eye.yaw = Number.NaN;
      return false;
    }
    const x = seen.prevX + (seen.x - seen.prevX) * alpha;
    const y = seen.prevY + (seen.y - seen.prevY) * alpha;
    const z = seen.prevH + (seen.h - seen.prevH) * alpha;
    if (Number.isNaN(eye.yaw)) {
      Object.assign(eye, { yaw: seen.rotation, x, y, z });
    }
    // (d'un kart à l'autre, et dans ses tête-à-queue : elle glisse)
    const ease = 1 - Math.exp(-delta / 260);
    const near = 1 - Math.exp(-delta / 90);
    eye.yaw += normalizeAngle(seen.rotation - eye.yaw) * ease;
    eye.x += (x - eye.x) * near;
    eye.y += (y - eye.y) * near;
    eye.z += (z - eye.z) * near;
    const a = degToRad(eye.yaw);
    this.camera.position.set(
      eye.x - Math.sin(a) * SPECTATE_BACK,
      -(eye.y - Math.cos(a) * SPECTATE_BACK),
      eye.z + SPECTATE_UP
    );
    this.lookTarget.set(eye.x, -eye.y, eye.z + 6);
    this.camera.lookAt(this.lookTarget);
    this.kart3d.hidden = false;
    this.blurAmount = 0;
    this.speedLines?.draw(0, this.speedFx.tint, 0);
    this.cameraYaw = eye.yaw;
    this.cameraPull = 0;
    return true;
  }

  /** The belvedere's shot this frame on the camera; false: none (or just over) */
  private panoramaCamera(now: number): boolean {
    const shot = this.panoramaShot;
    const island = this.island;
    const player = this.player;
    if (!shot || !island || !player) {
      return false;
    }
    const t = (now - shot.start) / BELVEDERE_TIME;
    if (t >= 1) {
      shot.resolve();
      return false;
    }
    type P = { x: number; y: number; z: number };
    const smooth = (u: number) => u * u * (3 - 2 * u);
    const mix = (a: P, b: P, u: number): P => ({
      x: a.x + (b.x - a.x) * u,
      y: a.y + (b.y - a.y) * u,
      z: a.z + (b.z - a.z) * u,
    });
    const ground = shot.at.z ?? island.heightAt(shot.at.x, shot.at.y);
    const kart: P = { x: player.x, y: player.y, z: player.h ?? ground };
    // (behind the kart, as the chase camera; over the ledge's edge; where it looks)
    const behind: P = { x: kart.x, y: kart.y + 45, z: kart.z + 26 };
    const over: P = {
      x: shot.at.x,
      y: shot.at.y + BELVEDERE_EYE.back,
      z: ground + BELVEDERE_EYE.up,
    };
    const ahead: P = { x: kart.x, y: kart.y - 200, z: kart.z + 8 };
    const views: P[] = BELVEDERE_VIEWS.map(([dx, dy, drop]) => ({
      x: shot.at.x + dx,
      y: shot.at.y + dy,
      z: Math.max(0, ground - drop),
    }));
    let eye: P;
    let look: P;
    if (t < 0.28) {
      const u = smooth(t / 0.28);
      eye = mix(behind, over, u);
      look = mix(ahead, views[0], u);
    } else if (t < 0.76) {
      // (a slow turn: the village to the north, the marsh, down on the hamlet)
      const u = smooth((t - 0.28) / 0.48) * (views.length - 1);
      const k = Math.min(views.length - 2, Math.floor(u));
      eye = over;
      look = mix(views[k], views[k + 1], u - k);
    } else {
      const u = smooth((t - 0.76) / 0.24);
      eye = mix(over, behind, u);
      look = mix(views.at(-1), ahead, u);
    }
    const camera = this.camera;
    camera.position.set(eye.x, -eye.y, eye.z);
    this.lookTarget.set(look.x, -look.y, look.z);
    camera.up.set(0, 0, 1);
    camera.lookAt(this.lookTarget);
    this.cameraFov("cinema");
    return true;
  }

  /** The bosses open (their zone's 3 challenges in bronze: BossService.unlocked) */
  setBosses(ids: readonly string[]) {
    this.bossOpen = [...ids];
    this.syncBossMarkers();
  }

  /** The open bosses' arenas: their mark on the ground */
  private syncBossMarkers() {
    const scene = this.scene;
    const island = this.island;
    if (!scene || !island) {
      return;
    }
    this.bossMarkers?.dispose();
    const open = this.bossArenas.filter((arena) =>
      this.bossOpen.includes(arena.id)
    );
    this.bossMarkers =
      open.length > 0
        ? new BossMarkers(scene, open, (x, y) => island.heightAt(x, y))
        : null;
    const markers = this.bossMarkers;
    if (open.some((arena) => arena.id === KRAKEN_ID)) {
      // (seen from the shore, its head out at sea)
      void KrakenView.loadFar().then((model) => {
        if (model && this.bossMarkers === markers) {
          markers?.lurk(model, KRAKEN_ARENA);
          void this.warm([model]);
        }
      });
    }
    const titan = open.find((arena) => arena.id === TITAN_ID);
    if (titan) {
      // (vu du rebord : endormi dans son lac)
      void TitanLaveView.loadFar().then((model) => {
        if (model && this.bossMarkers === markers) {
          markers?.sleep(model, titan, ASLEEP);
          void this.warm([model]);
        }
      });
    }
    const neon = open.find((arena) => arena.id === NEON_ID);
    if (neon) {
      // (son image flotte au-dessus de l'héliport du Toit Néon)
      void DjNeonView.loadFar().then((model) => {
        if (model && this.bossMarkers === markers) {
          markers?.sleep(model, neon, WAITING);
          void this.warm([model]);
        }
      });
    }
    const carpe = open.find((arena) => arena.id === CARPE_ID);
    if (carpe) {
      // (elle nage en rond au-dessus de son bassin)
      void CarpeView.loadFar().then((model) => {
        if (model && this.bossMarkers === markers) {
          markers?.sleep(model, carpe, CARPE_WAITING);
          void this.warm([model]);
        }
      });
    }
    for (const arena of open) {
      // (les autres, debout au milieu de leur cercle)
      void loadWaiting(arena).then((waiting) => {
        if (waiting && this.bossMarkers === markers) {
          const { door } = arena;
          const ground =
            door?.h ?? arena.floor ?? island.heightAt(arena.x, arena.y);
          markers?.stand(waiting, arena, ground);
          void this.warm([waiting.model]);
        }
      });
    }
    if (this.bossMarkers) {
      void this.warm([this.bossMarkers.root]);
    }
  }

  /** The bosses' arenas open on the island (the map's marks) */
  openBossArenas(): BossArena[] {
    return this.bossArenas.filter((arena) => this.bossOpen.includes(arena.id));
  }

  /**
   * The kart by an open boss's ring: its fight offered (`bossEntered`) until the kart
   * is away from it; the boss standing there is not driven through
   */
  private bossTrigger(player: Racer) {
    let inside: string | null = null;
    let near = false;
    for (const arena of this.openBossArenas()) {
      const at = arena.door ?? arena;
      const dist = Math.hypot(player.x - at.x, player.y - at.y);
      const reach = BossMarkers.reach(arena) + BOSS_INVITE;
      if (dist < reach) {
        inside = arena.id;
      }
      if (dist < reach + BOSS_LEAVE && arena.id === this.bossEntered()) {
        near = true;
      }
    }
    if (inside ? inside !== this.bossEntered() : !near) {
      this.bossEntered.set(inside);
    }
    const out = this.bossMarkers?.push(player.x, player.y);
    if (out) {
      player.x = out.x;
      player.y = out.y;
      player.speed *= 0.9;
    }
  }

  /** The race run now, if it is a boss fight */
  bossFight(): HubBossFight | null {
    return this.race instanceof HubBossFight ? this.race : null;
  }

  /**
   * The boss's fight launched in its arena (boss/hub-boss.ts): the player alone on its
   * start, its dome raised, the countdown, its own boxes. False: it could not start
   */
  startBoss(
    id: string,
    intro = true,
    debugArena: BossArena | null = null
  ): Promise<boolean> {
    this.bossIntro.set(intro);
    const arena =
      debugArena ?? this.bossArenas.find((entry) => entry.id === id);
    const info = bossInfo(id);
    const player = this.player;
    if (!arena || !info || !player) {
      return Promise.resolve(false);
    }
    // (Wukong's: 5 for every kart; the serpent's: by the kart)
    const hp =
      info.playerHp ??
      playerBossHp({
        weight: player.driver.stats.weight,
        gadget: this.gadget,
        driver: player.driver.id,
      });
    const rules: Rules = {
      mode: GameMode.arena,
      laps: null,
      items: true,
      difficulty: ROAM_CLASS,
      // (la Loterie des objets : des voisins à qui les essayer)
      opponents: info.id === "loterie" ? RAFFLE_NEIGHBOURS : 0,
      aiSkill: 0.7,
      countdown: true,
    };
    return this.launchRace(null, rules, null, null, { arena, info, hp });
  }

  /** The race over at once, the player at `place` (hubDebug.finish) */
  /**
   * The player's kart driven by the autopilot in the island's races (the console's
   * `hubDebug.autopilot(true)`: a race watched to its end, the tests in the browser)
   */
  private debugAutopilot = false;

  /** `hubDebug.neonMusique("b")` : un de ses trois morceaux de secours (neon-music.ts) */
  private readonly installNeonTune = addHubDebug(
    "neonMusique",
    (tune: NeonTuneId = "a") => (NEON_TUNE.chosen = tune)
  );

  /** `hubDebug.neon(4)` : DJ Néon, tout de suite à cette phase (1 à 4) */
  private readonly installNeon = addHubDebug("neon", (phase = 1) =>
    (this.bossFight()?.foe instanceof DjNeon
      ? Promise.resolve(true)
      : this.debugBoss(NEON_ID)
    ).then((on) => (on ? this.debugBossPhase(Number(phase)) : "impossible"))
  );

  /** `hubDebug.carpe(4)` : la Carpe céleste, tout de suite à cette phase (1 à 4) */
  private readonly installCarpe = addHubDebug("carpe", (phase = 1) =>
    (this.bossFight()?.foe instanceof Carpe
      ? Promise.resolve(true)
      : this.debugBoss(CARPE_ID)
    ).then((on) => (on ? this.debugBossPhase(Number(phase)) : "impossible"))
  );

  /** `hubDebug.capitaine(4)` : le Capitaine fantôme, tout de suite à cette phase (1 à 4) */
  private readonly installCapitaine = addHubDebug("capitaine", (phase = 1) =>
    (this.bossFight()?.foe instanceof Capitaine
      ? Promise.resolve(true)
      : this.debugBoss(CAPITAINE_ID)
    ).then((on) => (on ? this.debugBossPhase(Number(phase)) : "impossible"))
  );

  /** `hubDebug.moissonneuse(4)` : la Moissonneuse, tout de suite à cette phase (1 à 4) */
  private readonly installHarvest = addHubDebug("moissonneuse", (phase = 1) =>
    (this.bossFight()?.foe instanceof Moissonneuse
      ? Promise.resolve(true)
      : this.debugBoss(MOISSONNEUSE_ID)
    ).then((on) => (on ? this.debugBossPhase(Number(phase)) : "impossible"))
  );

  /** `hubDebug.titan(4)` : le Titan de lave, tout de suite à cette phase (1 à 4) */
  private readonly installTitan = addHubDebug("titan", (phase = 1) =>
    (this.bossFight()?.foe instanceof TitanLave
      ? Promise.resolve(true)
      : this.debugBoss(TITAN_ID)
    ).then(() => this.debugBossPhase(Number(phase)))
  );

  /** `hubDebug.kraken(4)` : son combat, tout de suite à cette phase (1 à 5) */
  private readonly installKraken = addHubDebug("kraken", (phase = 1) =>
    (this.bossFight()?.foe instanceof Kraken
      ? Promise.resolve(true)
      : this.debugBoss(KRAKEN_ID)
    ).then((on) => (on ? this.debugBossPhase(phase) : "impossible"))
  );
  private readonly installAutopilot = addHubDebug("autopilot", (on = true) => {
    this.debugAutopilot = on;
    if (this.race) {
      this.race.selfDriven = on;
    }
    return on ? "pilote automatique" : "pilote : le joueur";
  });

  debugFinish(place: number): string {
    if (!this.race || this.race.result) {
      return "pas de course";
    }
    this.race.debugFinish(performance.now(), place);
    return "arrivé";
  }

  /** A race's object given to the player (hubDebug.give); null: a heavy hit on it */
  debugGive(power: PowerId | null): string {
    const player = this.player;
    if (!this.race || !player) {
      return "pas de course";
    }
    if (power === null) {
      player.safeUntil = -1;
      this.powers?.hit(player, performance.now(), 0, null, { heavy: true });
      return "impact lourd";
    }
    player.power = power;
    player.powerUses = POWERS[power].uses;
    player.powerRollUntil = -1;
    return POWERS[power].name;
  }

  /** The compilations while playing, as text (the FPS line's detail) */
  compileReport(): string {
    return compileReport(this.compileWatch.read(), this.profile.name);
  }

  /** Une averse d'un bout à l'autre : ses nuages dans quelques secondes, puis elle */
  debugRain(): string {
    let slot = Math.floor(this.clock.total() / WEATHER_SLOT) + 1;
    // (un créneau sec avant elle, à l'endroit du kart)
    const biome = this.island?.biomeIndexAt(this.player.x, this.player.y) ?? 0;
    const dry = (at: number) => {
      const params = this.weather?.schedule.pick(biome, at).params;
      return !params || rainOf(params) === 0;
    };
    for (let k = 0; k < 16 && !dry(slot); k++) {
      slot++;
    }
    this.clock.force(null);
    this.clock.weather.set(null);
    this.clock.shift(slot * WEATHER_SLOT + 1.4 - this.clock.total());
    this.weather?.snap();
    this.rainTest = { weather: "rainy", from: slot + 1, to: slot + 2 };
    return "Les nuages arrivent, il pleut dans une bonne minute, pendant trois.";
  }

  /** Les façades revues souvent et selon le champ de vision, ou comme avant */
  debugFacades(on: boolean): string {
    this.props?.setSighting(on);
    return on ? "Façades : revues en roulant." : "Façades : comme avant.";
  }

  /** Les arbres et les maisons au loin, ou sans, pour comparer */
  debugHorizon(on: boolean): string {
    this.horizon?.show(on);
    return on ? "Horizon : peuplé." : "Horizon : sans arbres ni maisons.";
  }

  /** Les décors dessinés maintenant, du plus lourd au plus léger */
  debugDecors(): string {
    return (this.props?.census() ?? [])
      .map(
        (row) =>
          `${row.type}: ${row.near} détaillés, ${row.far} simples, ${Math.round(row.triangles)} triangles`
      )
      .join("\n");
  }

  /** The next frames' CPU and GPU times, the island's load (hubDebug.perf) */
  debugPerf(frames: number): Promise<HubPerfResult | null> {
    const renderer = this.renderer;
    if (!renderer || !this.running) {
      return Promise.resolve(null);
    }
    const used = (renderer.backend as { isWebGPUBackend?: boolean })
      .isWebGPUBackend
      ? "webgpu"
      : "webgl2";
    return this.perf.run(frames, `${used} ${this.profile.name}`);
  }

  /**
   * The island's cost layer by layer (hubDebug.perfSweep, the FPS panel's button):
   * the frames measured with each layer cut in turn; a text to copy
   */
  debugPerfSweep(
    options: SweepOptions = {},
    progress?: (done: number, total: number, step: string) => void
  ): Promise<string> {
    if (!this.renderer || !this.running) {
      return Promise.resolve("Île absente : rien mesuré.");
    }
    if (this.sweeping) {
      return Promise.resolve("Une mesure par couche est déjà en cours.");
    }
    this.sweeping = true;
    return runPerfSweep(this.sweepHost(), { ...options, progress }).finally(
      () => {
        this.sweeping = false;
      }
    );
  }

  /** What the sweep drives */
  private sweepHost(): PerfSweepHost {
    return {
      measure: (frames) => this.debugPerf(frames),
      layers: () =>
        [...this.sweepLayers()]
          .filter(([, objects]) => objects.length > 0)
          .map(([name, objects]) => ({ name, objects: objects.length })),
      configure: (config) => {
        if (!config) {
          this.sweep = null;
          if (this.sweepRatio !== null) {
            this.resolution.ratio = this.sweepRatio;
            this.sweepRatio = null;
            this.resize();
          }
          return;
        }
        this.sweepRatio ??= this.resolution.ratio;
        this.sweep = { hide: config.hide, skip: config.skip };
        const ratio = config.ratio ?? this.sweepRatio;
        if (Math.abs(ratio - this.resolution.ratio) > 0.001) {
          this.resolution.ratio = ratio;
          this.resize();
        }
      },
      ratio: () => this.renderer?.getPixelRatio() ?? 1,
      header: () => this.sweepHeader(),
    };
  }

  /**
   * The scene's layers for the sweep: their objects now (the props, the chunks,
   * built as the kart goes, taken again each frame); « autres »: the near scene's
   * other objects (the kart, the circuits' pieces, the markers...)
   */
  private sweepLayers(): Map<string, Object3D[]> {
    const layers = new Map<string, Object3D[]>();
    const props = this.props?.perfMeshes();
    const add = (name: string, objects: (Object3D | null | undefined)[]) =>
      layers.set(
        name,
        objects.filter((object): object is Object3D => !!object)
      );
    add("sol", this.chunks?.meshes() ?? []);
    add("eau", this.water?.meshes() ?? []);
    add("décors", props?.near ?? []);
    add("modèles lointains", props?.far ?? []);
    add("faune", props?.fauna ?? []);
    add("herbe et cultures", [
      this.grass?.mesh,
      this.crops?.mesh,
      this.tallCrops?.mesh,
    ]);
    add("météo", [
      this.particles?.group,
      this.wisps?.group,
      this.rainImpacts?.mesh,
    ]);
    add("repères lointains", this.farLandmarks?.allMeshes() ?? []);
    add("horizon", this.horizon?.allMeshes() ?? []);
    add("relief lointain", [this.farTerrain?.mesh]);
    add("ciel", [this.sky?.group]);
    add("ombres au sol", [this.shadows?.mesh]);
    const known = new Set([...layers.values()].flat());
    // (never a light, nor a group holding one: the scene's lights changed, every lit
    // material would be compiled again)
    const lit = (object: Object3D) => {
      let found = false;
      object.traverse((child) => {
        found ||= (child as { isLight?: boolean }).isLight === true;
      });
      return found;
    };
    add(
      "autres objets proches",
      (this.scene?.children ?? []).filter(
        (child) => !known.has(child) && !lit(child)
      )
    );
    return layers;
  }

  /** The sweep's layers hidden for a draw: the objects hidden (shown again after) */
  private sweepHide(names: readonly string[]): Object3D[] {
    if (names.length === 0) {
      return [];
    }
    const layers = this.sweepLayers();
    const hidden: Object3D[] = [];
    for (const name of names) {
      for (const object of layers.get(name) ?? []) {
        if (object.visible) {
          object.visible = false;
          hidden.push(object);
        }
      }
    }
    return hidden;
  }

  /** The sweep's header: the device, the settings, the loading, the pipelines */
  private sweepHeader(): string[] {
    const renderer = this.renderer;
    const settings = this.settings.value;
    const backend = (renderer?.backend as { isWebGPUBackend?: boolean })
      ?.isWebGPUBackend
      ? "webgpu"
      : "webgl2";
    const canvas = renderer?.domElement;
    const pipelines = (
      renderer as unknown as {
        _pipelines?: {
          caches?: Map<string, unknown>;
          programs?: {
            vertex?: Map<unknown, unknown>;
            fragment?: Map<unknown, unknown>;
          };
        };
      }
    )?._pipelines;
    const programs =
      (pipelines?.programs?.vertex?.size ?? 0) +
      (pipelines?.programs?.fragment?.size ?? 0);
    const watched = this.compileWatch.read();
    const steps = this.perf
      .loadSteps()
      .filter((step) => step.ms >= 50)
      .map((step) => `${step.step} ${(step.ms / 1000).toFixed(1)}`)
      .join(" · ");
    const load = this.perf.loadTime();
    const compile = this.loadCompile;
    return [
      `Roam Riders ${version} · ${backend} · profil ${this.profile.name} · ` +
        `${navigator.userAgent.match(/(iPad|iPhone|Macintosh|Android|Windows)[^);]*/)?.[0] ?? "?"}`,
      `Écran ${canvas?.width ?? 0}×${canvas?.height ?? 0} px (×${(renderer?.getPixelRatio() ?? 0).toFixed(2)}, ` +
        `appareil ×${window.devicePixelRatio}) · MSAA ${renderer?.samples ?? 0} · ` +
        `images/s max ${settings.maxFps} · résolution adaptative ${settings.adaptiveResolution}`,
      `Chargement ${load === null ? "?" : (load / 1000).toFixed(1)} s : ${steps}`,
      `Pipelines : ${pipelineSummary(pipelines?.caches?.keys() ?? [])}`,
      `Matériaux : ${compile?.pipelines ?? "?"} pipelines préparés en ${
        compile ? (compile.ms / 1000).toFixed(1) : "?"
      } s · ${pipelines?.caches?.size ?? "?"} pipelines, ${programs} shaders en tout · ` +
        `TSL ${(this.compileWatch.loadingNodeMs / 1000).toFixed(1)} s ` +
        `(${this.compileWatch.loadingBuilds} constructions, ${this.compileWatch.loadingSameBuilds} en double) · ` +
        `en jeu : ${watched.sync} compilations, ${watched.hitches} saccades`,
      ...(this.compileWatch.sameBuilds.size > 0
        ? [
            `TSL en double : ${[...this.compileWatch.sameBuilds]
              .map(([name, count]) => `${name} ${count}`)
              .join(", ")}`,
          ]
        : []),
    ];
  }

  /**
   * Every material of the scene compiled now (in the background, the far scene too,
   * the promise kept for the loading screen): every object, seen or not from the
   * spawn (WebGPU makes a pipeline the first time an object is drawn: at once, a
   * hitch, unless made here), and again for the discovery's mirror (its image's
   * format another: pipelines of its own). `reveal` runs a compile with every
   * prop type's mesh shown (HubProps.compileAll).
   */
  /**
   * The loading's compile waited for, its gauge filled as its pipelines are made (out
   * of as many as the last loading's at least: known only as they are asked for, the
   * gauge not going back); their count kept for the next loading
   */
  private async followCompile(compiling: Promise<unknown>) {
    const watch = this.compileWatch;
    const from = { started: watch.started, ready: watch.ready };
    const webgpu = (this.renderer?.backend as { isWebGPUBackend?: boolean })
      ?.isWebGPUBackend;
    const key = `${webgpu ? "webgpu" : "webgl2"}.${this.profile.id}`;
    const counts = readPipelineCounts();
    let shown = 0;
    const show = () => {
      const ready = watch.ready - from.ready;
      const total = Math.max(
        watch.started - from.started,
        counts[key] ?? PIPELINES_GUESS,
        1
      );
      shown = Math.max(shown, Math.min(1, ready / total));
      this.loadStep(
        0.9 + 0.09 * shown,
        `Préparation des matériaux · ${Math.min(ready, total)} / ${total}`
      );
    };
    show();
    const timer = setInterval(show, 100);
    const begun = performance.now();
    const frames = hurryFrames();
    try {
      await compiling;
    } finally {
      frames();
      clearInterval(timer);
    }
    counts[key] = watch.started - from.started;
    this.loadCompile = {
      pipelines: watch.started - from.started,
      ms: Math.round(performance.now() - begun),
    };
    writePipelineCounts(counts);
  }

  private compileScene(reveal: (compile: () => void) => void) {
    const renderer = this.renderer;
    this.adaptForNodes();
    const everywhere = { everywhere: true, reveal };
    const jobs = [
      this.compileNodes(renderer, this.scene, this.camera, null, everywhere),
      this.compileNodes(renderer, this.farScene, this.farCamera, null, {
        everywhere: true,
      }),
    ];
    // (le masque des ombres au sol : son matériau pour sa cible, préparé même coupé)
    const shadows = this.shadows;
    if (shadows) {
      jobs.push(
        shadows.compileWith((scene, camera, target) =>
          this.compileNodes(renderer, scene, camera, null, {
            everywhere: true,
            target,
          })
        )
      );
    }
    const mirror = this.mirror;
    if (mirror) {
      const frame = mirror.framePass;
      jobs.push(
        this.compileNodes(renderer, this.scene, mirror.camera, null, {
          ...everywhere,
          target: mirror.renderTarget,
        }),
        this.compileNodes(renderer, frame.scene, frame.camera)
      );
    }
    // (the motion blur on: the frame's pipelines for its target, its quad, made
    // now rather than at the first boost)
    const blur = this.motionBlur;
    const settings = this.settings.value;
    const reduced = prefersReducedMotion();
    const blurOn = settings.motionBlur && !reduced;
    // (le quad du flou de chaleur trace aussi les contours du style dessiné : préparé
    // toujours, avec la scène dans la cible, le style allumé ou non — l'allumer en
    // jeu ne compile rien)
    if (blur) {
      jobs.push(
        this.compileNodes(renderer, this.scene, this.camera, null, {
          ...everywhere,
          target: blur.target,
        }),
        this.compileNodes(renderer, this.farScene, this.farCamera, null, {
          everywhere: true,
          target: blur.target,
        }),
        ...(blurOn
          ? [this.compileNodes(renderer, blur.blurPass, blur.camera)]
          : []),
        this.compileNodes(renderer, blur.hazePass, blur.camera)
      );
    }
    this.compiling = Promise.all(jobs);
  }

  /**
   * A new object (a chunk of ground, as it comes) prepared in the background for the
   * discoveries' mirror: its resources for that image made now, a few at a time, not
   * all at once in the frame of the next discovery (the loading's compile has those
   * there from the start)
   */
  private prepareForMirror(object: Object3D) {
    const mirror = this.mirror;
    const renderer = this.renderer;
    if (!mirror || !renderer || this.loading()) {
      return;
    }
    void this.compileNodes(renderer, object, mirror.camera, this.scene, {
      everywhere: true,
      target: mirror.renderTarget,
    });
  }

  /** What the circuits' traps and belts need from the hub */
  /**
   * New objects in the scene drawn once their shaders are compiled: on a hidden layer
   * meanwhile (still compiled, not drawn: the camera sees it while compiling), compiled
   * in the background (WebGPU's pipelines made apart, KHR_parallel_shader_compile on
   * WebGL 2), back on theirs when ready; for the discovery's mirror too. A feature
   * group's programs go with it when it is let go: compiled again each time it comes
   * near.
   */
  private warm(objects: Object3D[]): Promise<void> {
    const renderer = this.renderer;
    const scene = this.scene;
    const camera = this.camera;
    if (!renderer || !scene || !camera || objects.length === 0) {
      return Promise.resolve();
    }
    const masks = new Map<Object3D, number>();
    for (const object of objects) {
      object.traverse((child) => {
        masks.set(child, child.layers.mask);
        child.layers.set(WARM_LAYER);
      });
    }
    const show = () => {
      for (const [child, mask] of masks) {
        child.layers.mask = mask;
      }
    };
    // (only theirs: the scene's other materials are ready; all of theirs, seen or not)
    const mirror = this.mirror;
    return Promise.all(
      objects.flatMap((object) => [
        this.compileNodes(renderer, object, camera, scene, {
          everywhere: true,
        }),
        ...(mirror
          ? [
              this.compileNodes(renderer, object, mirror.camera, scene, {
                everywhere: true,
                target: mirror.renderTarget,
              }),
            ]
          : []),
      ])
    ).then(show, show);
  }

  /** The new objects of a race launched: their programs compiled, drawn once ready */
  private raceAdded(scene: Scene, before: Set<Object3D>): Object3D[] {
    return scene.children.filter((child) => !before.has(child));
  }

  /**
   * The renderer's compileAsync, one at a time (three's precompilation state is
   * the renderer's own: two at once break each other). Its objects are read at its
   * start (three takes them at once, then compiles them over the next frames), when
   * its turn comes: then, `everywhere`, the ones out of the camera's view too
   * (compileAsync culls as a frame does), those on the warm-up's hidden layer, `target`
   * the image drawn to (the mirror's: its pipelines are not the screen's), `reveal`
   * round it (the props' empty types shown).
   */
  private compileNodes(
    renderer: HubRenderer,
    object: Object3D,
    camera: Camera,
    scene: Scene | null = null,
    options: CompileOptions = {}
  ): Promise<unknown> {
    const run = () => {
      let started: Promise<unknown> = Promise.resolve();
      const start = () => {
        started = compileEverywhere(renderer, object, camera, scene, options);
      };
      if (options.reveal) {
        options.reveal(start);
      } else {
        start();
      }
      return started;
    };
    const queued = this.compileQueue;
    const next = (queued ? queued.then(run) : run()).catch((error: unknown) =>
      console.warn(error)
    );
    this.compileQueue = next;
    void next.then(() => {
      if (this.compileQueue === next) {
        this.compileQueue = null;
      }
    });
    return next;
  }

  private featuresHost(): HubFeaturesHost {
    const island = this.island;
    return {
      heightAt: (x, y) => this.terrain?.heightAt(x, y) ?? 0,
      isWall: (x, y) =>
        !!this.terrain &&
        this.terrain.ground(x, y) <= WALL &&
        !this.terrain.isWater(x, y),
      // (a race with objects: a shield takes the hit)
      // (a race together: each kart's traps on its own player's side)
      hit: (racer, now) => {
        if (this.powers instanceof OnlinePowers) {
          return this.powers.trapHit(racer, now, HIT_SPIN);
        }
        return this.powers
          ? this.powers.hit(racer, now, HIT_SPIN)
          : spinKart(racer, now);
      },
      hopHeight: (racer, now) => this.racerService.getJumpHeight(racer, now),
      // (a kart in the race's magnet: out of play, as in the races)
      active: (racer) => !(this.race?.carrying(racer) ?? false),
      fall: (racer, now) =>
        this.race
          ? this.race.startFall(racer, now)
          : this.fallThrough(racer, now),
      solidFloor: true,
      // (Lava Works' pouring ladles: the factory's model, traps/lava-traps.ts)
      ladle: () => lavaLadlePieces(),
      // (the gala's waiters crossing the banquet hall: their model, traps.ts Walker)
      figure: (kind) => {
        const geometry = kind === "waiter" ? waiterFigure() : null;
        return geometry && { geometry, scale: 1 };
      },
      sound: (kind, volume) => {
        if (!this.silent) {
          this.audio.synth((ctx, out) => playTrapSound(ctx, out, kind, volume));
        }
      },
      ready: ([x0, y0, x1, y1]) => {
        const cell = island.info.cell;
        return [
          [x0, y0],
          [x1, y0],
          [x0, y1],
          [x1, y1],
          [(x0 + x1) / 2, (y0 + y1) / 2],
        ].every(([x, y]) =>
          island.pointLoaded(
            Math.min(island.info.cols - 1, Math.round(x / cell)),
            Math.min(island.info.rows - 1, Math.round(y / cell))
          )
        );
      },
      warm: (objects) => this.warm(objects),
      surface: (box) =>
        decalSurface(
          box,
          island.info.decals ?? [],
          island.info.decalPages ?? [],
          (page) => {
            const texture = HUB_DECALS.uDecalPages.value[page];
            // (its page not loaded yet: the 1-texel blank)
            return (texture?.image as { width?: number } | null)?.width > 1
              ? texture
              : null;
          }
        ),
      // (a belt: never into a wall or up a cliff; in a race, the checkpoints it
      // carries the kart through count — the slide of la Forêt des Champignons, the
      // factory's deck)
      push: (racer, dx, dy) => this.racerService.push(racer, dx, dy),
      // (the guided bounces, la Forêt des Champignons : the player's steering in
      // the air, its keys of this tick; the AIs fly straight)
      steer: (racer) => {
        if (racer !== this.player || this.paused) {
          return 0;
        }
        const actions = this.race
          ? (this.raceInput ?? NO_ACTIONS)
          : this.controls.getAction();
        return (
          actions.steer ??
          (actions[MoveAction.turn_right] ? 1 : 0) -
            (actions[MoveAction.turn_left] ? 1 : 0)
        );
      },
      landed: (racer) => {
        if (this.race) {
          this.race.landed(racer);
          return;
        }
        this.terrain?.place(racer.x, racer.y, undefined);
        // (on the ground at its arc's end: a tractor beam's, the hangar of the ship in
        // the air or the crater under it)
        this.terrain?.attend(racer.h);
        this.racerService.resetHeight(racer);
      },
      thrown: (racer) => {
        if (!this.silent && racer === this.player) {
          if (this.features?.beaming(racer)) {
            this.audio.synth((ctx, out) =>
              playTrapSound(ctx, out, "charge", 0.8)
            );
          } else {
            this.playGame("lieu-champignon");
          }
        }
      },
    };
  }

  /** Through a trapdoor: the kart falls, put back past it (its `lastDryX`, `lastDryY`) */
  private fallThrough(racer: Racer, now: number) {
    if (racer.fallStart >= 0) {
      return;
    }
    this.safe = {
      x: racer.lastDryX,
      y: racer.lastDryY,
      rotation: racer.rotation,
      tunnel: this.terrain?.tunnel,
    };
    racer.fallStart = now;
    racer.respawned = false;
    racer.falls++;
    racer.trick = false;
    racer.accelerationLevel = 0;
    racer.speed = 0;
    this.racerService.cancelDrift(racer);
  }

  // ---- A race on the island itself (race/hub-race.ts) ----

  /** The race of a circuit run on the island itself, null when it has its map apart */
  raceCourse(id: string): HubRaceCourse | null {
    return isPlot(id)
      ? (this.archipel?.courseOf(id) ?? null)
      : (this.races.find((race) => race.id === id) ?? null);
  }

  /** A race is run on the island now */
  racing(): boolean {
    return this.race !== null;
  }

  /**
   * The race run now, for its mini-map: its circuit, its karts (the player first),
   * its arena (a battle: its floor drawn, not a track)
   */
  raceMap(): {
    course: HubRaceCourse;
    racers: readonly Racer[];
    arena?: HubArena;
    /** An arena's game: its marks, the karts' colours (the teams, the bomb...) */
    game?: ArenaMode | null;
  } | null {
    return this.race;
  }

  /**
   * The circuit's race launched where it lies: the opponents on its starting grid (the
   * player's kart on its last place), its dome raised, the countdown. False when it
   * could not start (no such race, one already run).
   */
  async startRace(
    id: string,
    rules: Rules,
    together: { setup: RaceSetup; me: string; host: boolean } | null = null,
    intro = false
  ): Promise<boolean> {
    return this.launchRace(
      this.raceCourse(id),
      rules,
      together,
      null,
      null,
      intro
    );
  }

  /**
   * Une coupe : de cette course finie à la suivante, sans repasser par l'île ; à la fin,
   * le kart revient d'où la coupe est partie. Faux : elle n'a pas pu partir, le kart est
   * rendu à l'île
   */
  async nextRace(
    id: string,
    rules: Rules,
    together: { setup: RaceSetup; me: string; host: boolean } | null = null
  ): Promise<boolean> {
    if (!this.race || (this.online && !together)) {
      return false;
    }
    const back = this.raceReturn;
    const dived = this.deepReturn;
    // (levé avant de ranger la course, comme retryRace)
    this.raceComing.set(true);
    this.clearRace();
    let started = false;
    try {
      started = await this.startRace(id, rules, together, !together);
    } finally {
      this.raceComing.set(false);
    }
    if (started) {
      this.raceReturn = back;
      this.deepReturn = dived;
    } else if (back && this.running) {
      await this.teleport(back.x, back.y, back.rotation);
    }
    return started;
  }

  /** Venu de loin d'un coup (une coupe) : les rues et la météo d'ici, tout de suite */
  private arriveFar() {
    this.streets?.update(this.player.x, this.player.y, LOAD_BUILD_BUDGET);
    this.weather?.snap();
    this.resolution.settle();
  }

  /**
   * D'où part le kart pour une course, là où elle le rendra : sa place, à sa hauteur ;
   * porté (un manège, l'avion, l'aimant), tombé, ou en l'air au-dessus d'un endroit où
   * l'on ne se pose pas : le dernier sol sûr
   */
  private raceBack(player: Racer): HubReturn | null {
    const where = this.position();
    if (!where) {
      return null;
    }
    const carried =
      this.kermesse.coaster.on ||
      this.guide.tour.aboard ||
      this.shoreCarry !== null ||
      player.fallStart >= 0;
    if (carried || (player.airborne && !this.landsAt(player))) {
      return { ...this.safe };
    }
    return { ...where, h: player.h };
  }

  /** Le kart en l'air se poserait bien ici : ni mur, ni lave, ni eau sans flotter */
  private landsAt(player: Racer): boolean {
    const { x, y } = player;
    const floats =
      this.abilities.has("amphibie") || this.abilities.has("plongee");
    return (
      this.safeGround(x, y) &&
      !this.racerService.blocked(player, x, y) &&
      (!this.terrain?.isWater(x, y) ||
        (floats && this.terrain.waterDepth(x, y) > 0))
    );
  }

  /** En ligne, les capacités prêtées pour cette course que le joueur n'a pas (loan-card) */
  readonly raceLoan = signal<readonly AbilityId[]>([]);

  /** Le plan d'une course de coupe à l'écran (son titre : la page) */
  readonly raceIntro = signal(false);

  skipRaceIntro() {
    if (!this.paused) {
      this.race?.skipIntro(performance.now());
    }
  }

  /** The arena whose games are played on the island itself, null: not on it (none) */
  arenaCourse(id: string): HubArena | null {
    return this.arenas.find((arena) => arena.id === id) ?? null;
  }

  /**
   * The arena's game played where it lies (race/hub-battle.ts; its Bataille, or its
   * Survie, Bombe, Épidémie, Zone, Drapeau: race/hub-arena-game.ts): the AIs on its
   * starts (the player's kart on the last one), its item boxes on its places, its
   * dome raised, the countdown. Together (an online party: `together`, the host's
   * grid): each kart on its start, the host's game followed by the guests
   * (race/hub-online-arena.ts). False when it could not start.
   */
  async startBattle(
    id: string,
    rules: Rules,
    together: { setup: RaceSetup; me: string; host: boolean } | null = null
  ): Promise<boolean> {
    const arena = this.arenaCourse(id);
    if (!arena || !rules.battle) {
      return false;
    }
    return this.launchRace(arena.course, rules, together, arena);
  }

  /**
   * A race of the island launched (`arena`: an arena's battle, run as one; `boss`: a
   * boss's fight, the player alone, its course its arena's)
   */
  private async launchRace(
    course: HubRaceCourse | null,
    rules: Rules,
    together: { setup: RaceSetup; me: string; host: boolean } | null,
    arena: HubArena | null,
    boss: { arena: BossArena; info: FightInfo; hp: number } | null = null,
    intro = false
  ): Promise<boolean> {
    if (boss) {
      course = bossCourse(boss.arena);
    }
    const island = this.island;
    const player = this.player;
    if (!course || !island || !player || this.race || this.raceStarting) {
      return false;
    }
    this.raceStarting = true;
    // (la Cité engloutie : au fond, d'où qu'on parte)
    const deep = course.id === CITY_RACE ? this.deep : null;
    if (course.id === CITY_RACE && !deep) {
      this.raceStarting = false;
      return false;
    }
    // (invité pendant qu'il plongeait : il y retourne après)
    const dived = deep ? null : this.diveBack(player);
    if (!deep) {
      this.leaveDeep();
    }
    this.raceComing.set(true);
    try {
      const [x0, y0, x1, y1] = course.box;
      // (Wukong's models, loaded once: drawn as the fight is made)
      const wukongModels =
        boss?.info.id === "wukong" ? await WukongView.load() : null;
      const bourbeuxModel =
        boss?.info.id === "bourbeux" ? await BourbeuxView.load() : null;
      if (boss?.info.id === "kraken") {
        for (const url of krakenSoundFiles()) {
          void this.audio.buffer(url);
        }
      }
      const krakenModels =
        boss?.info.id === "kraken" ? await KrakenView.load() : null;
      const dragonModel =
        boss?.info.id === "dragon-azur" ? await AzureDragonView.load() : null;
      if (dragonModel) {
        for (const url of readySounds("dragon")) {
          void this.audio.buffer(url);
        }
      }
      const aigleModels =
        boss?.info.id === "aigle" ? await AigleView.load() : null;
      const kingModels =
        boss?.info.id === MUSHROOM_KING_ID
          ? await RoiChampignonView.load()
          : null;
      if (kingModels) {
        for (const url of readySounds("roi")) {
          void this.audio.buffer(url);
        }
      }
      const colosseModels =
        boss?.info.id === COLOSSE_ID ? await ColosseView.load() : null;
      if (colosseModels) {
        for (const url of readySounds("colosse")) {
          void this.audio.buffer(url);
        }
      }
      const titanModels =
        boss?.info.id === TITAN_ID ? await TitanLaveView.load() : null;
      if (titanModels) {
        for (const url of readySounds("titan")) {
          void this.audio.buffer(url);
        }
      }
      const capitaineModel =
        boss?.info.id === CAPITAINE_ID ? await CapitaineView.load() : null;
      if (capitaineModel) {
        for (const url of readySounds("capitaine")) {
          void this.audio.buffer(url);
        }
      }
      const neonModels =
        boss?.info.id === NEON_ID ? await DjNeonView.load() : null;
      if (neonModels) {
        for (const url of readySounds("neon")) {
          void this.audio.buffer(url);
        }
      }
      const harvestModels =
        boss?.info.id === MOISSONNEUSE_ID
          ? await MoissonneuseView.load()
          : null;
      if (harvestModels) {
        for (const url of readySounds("moissonneuse")) {
          void this.audio.buffer(url);
        }
      }
      const carpeModels =
        boss?.info.id === CARPE_ID ? await CarpeView.load() : null;
      if (carpeModels) {
        for (const url of readySounds("carpe")) {
          void this.audio.buffer(url);
        }
      }
      // (its model not loaded, offline: no fight against nothing)
      if (
        (boss?.info.id === "dragon-azur" && !dragonModel) ||
        (boss?.info.id === "aigle" && !aigleModels) ||
        (boss?.info.id === MUSHROOM_KING_ID && !kingModels) ||
        (boss?.info.id === COLOSSE_ID && !colosseModels) ||
        (boss?.info.id === TITAN_ID && !titanModels) ||
        (boss?.info.id === CAPITAINE_ID && !capitaineModel) ||
        (boss?.info.id === NEON_ID && !neonModels) ||
        (boss?.info.id === MOISSONNEUSE_ID && !harvestModels) ||
        (boss?.info.id === CARPE_ID && !carpeModels)
      ) {
        return false;
      }
      if (deep) {
        await this.readyDeep(deep);
      } else {
        await island.ensureAround(
          (x0 + x1) / 2,
          (y0 + y1) / 2,
          Math.hypot(x1 - x0, y1 - y0) / 2 + RACE_GROUND_MARGIN
        );
      }
      if (isPlot(course.id)) {
        this.settlePlot(PLOTS.findIndex(({ id }) => id === course.id));
      }
      // (the eagle's rocks: the island's own, or put up for the debug's arena)
      if (boss?.info.id === "aigle" && !boss.arena.aerie && this.farScene) {
        this.raiseAerie(boss.arena, this.scene, this.farScene);
      }
      // (la scène de DJ Néon, tendue au-dessus du toit le temps du combat)
      if (boss?.info.id === NEON_ID) {
        this.kartClimb.crags.set(NEON_ID, [stageCrag(boss.arena)]);
      }
      let opponents: Racer[];
      let online: HubOnlineRace | null = null;
      /** Each opponent's 3D look (the AIs': their own, see aiLook) */
      const looks3d = new Map<Racer, Kart3dLook>();
      let place = course.grid[0];
      /** Its start's place (an arena's: its way too) */
      let mine = 0;
      /** A game together: its karts in the grid's order (the same on every side) */
      const order: Racer[] = [];
      if (together) {
        // A race together: the grid as the host made it, each kart its own place
        online = new HubOnlineRace(
          together.setup,
          together.me,
          together.host,
          this.multi
        );
        opponents = [];
        const grid = together.setup.grid.slice(0, course.grid.length);
        grid.forEach((slot, i) => {
          if (slot.id === together.me) {
            place = course.grid[i];
            mine = i;
            order.push(player);
            online.ids.set(player, slot.id);
            // (its pseudo on the standings, as the others see it)
            player.name = slot.name;
            return;
          }
          const racer = gridRacer(
            course.checkpoints,
            rules.difficulty,
            this.lookDriver(slot.look),
            course.grid[i],
            // (an arena: each kart on its start, facing its way)
            arena?.spawns[i]?.direction ?? course.start.direction,
            {
              name: slot.name,
              tint: null,
              // (the AIs: the host's own; the others' karts: driven elsewhere)
              ai: together.host && slot.ai ? createAi(i, grid.length) : null,
            }
          );
          online.ids.set(racer, slot.id);
          looks3d.set(racer, kart3dLookOf(slot.look));
          opponents.push(racer);
          order.push(racer);
        });
      } else {
        // (a boss fight: nobody else, but the raffle's neighbours, on its ring)
        const count = boss
          ? rules.opponents
          : Math.max(0, Math.min(rules.opponents, course.grid.length - 1));
        const grid: readonly (Point & { direction?: number })[] = boss
          ? neighbourGrid(course, count)
          : course.grid;
        const all = this.drivers.drivers();
        const drivers = rules.opponentIds
          ? rules.opponentIds
              .map((driverId) => all.find((driver) => driver.id === driverId))
              .filter((driver) => !!driver)
              .slice(0, count)
          : pickOpponents(openPilots(all), player.driver, count);
        const looks = opponentLooks(player.driver, drivers);
        // (an arena: each kart on its start, facing its way)
        opponents = drivers.map((driver, i) =>
          gridRacer(
            course.checkpoints,
            rules.difficulty,
            aiDriver(driver),
            grid[i],
            arena?.spawns[i].direction ??
              grid[i].direction ??
              course.start.direction,
            { ...looks[i], ai: createAi(i, drivers.length, rules.aiSkill) }
          )
        );
        // (un combat : le joueur sur son départ, les voisins ailleurs)
        place = course.grid[boss ? 0 : opponents.length];
        mine = boss ? 0 : opponents.length;
      }
      const designs = await Promise.all(
        opponents.map((racer) =>
          firstValueFrom(this.racerService.loadDesignElement(racer))
        )
      );
      const scene = this.scene;
      if (!this.running || this.player !== player || !scene || this.race) {
        for (const design of designs) {
          design.material.map?.dispose();
          design.material.dispose();
        }
        return false;
      }
      // The opponents' 3D karts and pilots loaded before they are shown (their
      // sprites else, then the models popping in), then compiled for the screen and
      // the mirror, hidden meanwhile: no frame compiling them at the start
      const karts = opponents.map((racer) => {
        const kart = new HubKart3d();
        return {
          racer,
          kart,
          shown: kart
            .show(racer, looks3d.get(racer) ?? aiLook(racer.driver.id))
            .catch(() => false),
        };
      });
      await Promise.race([
        Promise.all(karts.map(({ shown }) => shown)),
        new Promise((resolve) => setTimeout(resolve, KARTS_LOAD_WAIT)),
      ]);
      for (const { racer, kart } of karts) {
        this.raceKarts.set(racer, kart);
      }
      if (!this.running || this.player !== player || this.race) {
        for (const design of designs) {
          design.material.map?.dispose();
          design.material.dispose();
        }
        return false;
      }
      // (its height too: back on the deck it was on, the Vaisseau alien's hangar in
      // the air, not on the ground under it)
      const back = this.raceBack(player);
      if (deep) {
        this.diveToCity(deep, player, place, course);
      }
      for (const design of designs) {
        scene.add(design.obj);
      }
      await this.warm(designs.map((design) => design.obj));
      if (!this.running || this.player !== player || this.race) {
        return false;
      }
      // (the race's own objects, the items' boxes, the dome...: compiled as they come)
      const before = new Set(scene.children);
      // The player's kart on its place (alone: the grid's last), its race not begun
      player.x = player.prevX = place.x;
      player.y = player.prevY = place.y;
      player.rotation = player.prevRotation =
        arena?.spawns[mine]?.direction ?? course.start.direction;
      player.airborne = false;
      player.vz = 0;
      player.heading = player.rotation;
      player.speed = 0;
      player.accelerationLevel = 0;
      player.fallStart = -1;
      player.respawned = false;
      this.letGo(player);
      player.spinUntil = -1;
      player.knockX = 0;
      player.knockY = 0;
      player.nbCheckpoint = -1;
      player.checkpoint = course.checkpoints.at(-1);
      player.turn = 0;
      player.finishTime = null;
      player.difficulty = rules.difficulty;
      clearItems(player);
      this.racerService.cancelDrift(player);
      if (this.terrain) {
        this.terrain.inside = -1;
      }
      this.racerService.course = {
        checkpoints: course.checkpoints,
        racingLine: course.racingLine,
      };
      const racers = [player, ...opponents];
      // (on the ground at the start's height: a start on a deck in the air, the
      // Vaisseau alien's hangar, not the crater under it)
      const startLevel = lineLevel(course, 0);
      for (const racer of racers) {
        if (startLevel !== undefined) {
          this.terrain?.attend(startLevel);
        }
        // (la Cité engloutie : CityRace pose les siens, dans l'eau)
        if (!deep) {
          this.racerService.resetHeight(racer);
        }
      }
      this.wade = 0;
      if (!deep) {
        this.cameraGround = player.h;
        this.onPad = this.padAt(player.x, player.y);
        this.doors?.placed(player.x, player.y);
        this.padEntered.set(null);
        for (let k = 0; k < 40 && !this.chunks.ready(player.x, player.y); k++) {
          this.chunks.update(player.x, player.y, LOAD_BUILD_BUDGET);
        }
        this.props.update(player.x, player.y, true);
        this.raceSky(rules);
        if (intro || together?.setup.settings.cup) {
          this.arriveFar();
        }
      }
      // (launched while the game waits, a teleport's flash: from the pause's start,
      // its clocks are moved on by the whole pause when it ends)
      const now = this.raceClock(performance.now());
      let race: HubRace;
      if (boss) {
        race = new HubBossFight(
          boss.arena,
          boss.info,
          rules,
          player,
          this.bossHost(),
          now,
          boss.hp,
          Math.random,
          opponents
        );
      } else if (arena) {
        const battle = new HubBattle(
          arena,
          rules,
          racers,
          this.battleHost(),
          now
        );
        race = battle;
        if (together && online) {
          // (a game together: its teams, its paint's slots in the grid's order; the
          // players' karts (all out: over); a guest's side follows the host's game)
          battle.order = order;
          battle.humans = new Set(
            racers.filter((racer) => racer === player || online.human(racer))
          );
          battle.follower = !together.host;
        }
        // Its game (none: the Bataille), its objects made now: compiled with the
        // race's (their ground: the arena's floor, at its level)
        const level = player.h;
        const terrain = this.terrain;
        playIslandGame(battle, {
          scene,
          heightAt: (x, y) =>
            terrain ? terrain.at(level, () => terrain.heightAt(x, y)) : 0,
          open: (x, y) =>
            !battle.outside(x, y) && (terrain?.ground(x, y) ?? 0) > WALL,
          sound: (kind) => {
            if (!this.silent) {
              this.audio.playSound(
                kind === "bad" ? SoundKey.bonus : SoundKey.superbonus
              );
            }
          },
          // (sa fin entendue comme un K.O., même loin ; le kart reste là, en épave)
          wrecked: (racer) =>
            this.playGame(
              "course-ko",
              Math.max(0.3, itemVolume(racer.x - player.x, racer.y - player.y))
            ),
          boost: (racer, amount, duration) =>
            this.racerService.setBonus(racer, amount, duration),
          spin: (racer, at) =>
            this.powers?.hit(racer, at, ARENA_GAME_SPIN) ?? false,
        });
        if (online) {
          this.onlineArena = new HubOnlineArena(
            battle,
            {
              idOf: (racer) => online.ids.get(racer),
              racerOf: (id) => online.racerOf(id),
            },
            online.host
          );
        }
        // (the rink's ice slippery within its dome, as on its map apart)
        if (this.island) {
          this.island.zoneGrip =
            arena.grip < 1 ? { box: arena.course.box, grip: arena.grip } : null;
        }
      } else if (deep) {
        race = deep.race = this.cityRace(deep, course, rules, racers, now);
      } else {
        race = new HubRace(course, rules, racers, this.raceHost(), now);
        this.startWaves(race, scene);
      }
      this.bossTold = false;
      this.powerKept.set(0);
      race.selfDriven = this.debugAutopilot;
      // (out of a guided bounce's arc: the race puts the karts on its grid)
      for (const racer of racers) {
        this.features?.land(racer);
      }
      this.race = race;
      // (aspiré ou repêché à l'instant : rien n'en reste dans la course)
      this.shoreCarry = null;
      player.sunk = 0;
      this.raceReturn = back;
      if (!deep) {
        this.deepReturn = dived;
      }
      // (the abilities its course needs lent to all: the rule of the races together,
      // abilities.ts; the kart back where it was after it, whoever launched it)
      this.abilities.loan.start(
        back,
        COURSE_NEEDS[arena?.id ?? course?.id ?? ""] ?? []
      );
      this.raceLoan.set(online ? this.abilities.loan.news : []);
      this.online = online;
      if (intro) {
        race.introduce(now, INTRO_TIME);
        this.raceIntro.set(true);
      }
      if (online) {
        // (the karts driven elsewhere: their states the network's; the start: the
        // host's, once everybody is there)
        for (const racer of opponents) {
          if (!racer.ai) {
            race.remotes.set(racer, { progress: -1, finish: null });
          }
        }
        race.waitStart();
      }
      const treats = arena || boss ? null : RACE_TREATS[course.id];
      if (treats) {
        this.coins = new RaceCoins(scene, treats.coins);
        race.coins = 0;
      }
      const spots = arena ? arena.itemSpots : course.boxes;
      if (rules.items && spots.length > 0) {
        // The circuit's item boxes where its race has them, on the island's relief
        // (an arena's: on its places; "crazy" objects: back sooner)
        const walls = this.features?.antiGravity() ?? null;
        const options: PowersOptions = {
          spots,
          crate: crateFor(arena?.id ?? course?.id),
          surface: walls ? new SurfacePlacer(walls.rig.track) : null,
          // (la Cité engloutie : les objets flottent dans l'eau, rien sur une route)
          relief: !(race instanceof CityRace),
          water: race instanceof CityRace,
          levels: LEVELS_APART,
          // (the missiles, the elek ball follow the circuit's line; a battle: none)
          line: arena || boss ? null : course.racingLine,
          battle: race instanceof HubBattle || race instanceof HubBossFight,
          // (a boss: the missiles after it, bursting on its body where it is drawn,
          // in the air; the rocks' blasts on it)
          ...(race instanceof HubBossFight
            ? {
                foe: race.powersFoe(() => {
                  if (!this.silent) {
                    this.audio.playSound(SoundKey.superbonus);
                  }
                }),
              }
            : {}),
          // (Bourbeux's flood: his boxes float on it)
          ...(boss
            ? {
                boxLift: (x: number, y: number) => this.arenaLift(x, y),
              }
            : {}),
          ...(rules.battle?.crazy ? { respawn: CRAZY_BOX_RESPAWN } : {}),
          // (the weapons' permits: the player's objects upgraded, alone on the
          // island only; a game together: everyone's the same, school/weapon-school.ts)
          upgrades: (racer: Racer) =>
            racer === player
              ? boostFor(online ? "online" : "island", this.permits)
              : null,
          // (the Épidémie: its boxes back later, potions now and then)
          ...(rules.battle?.game === "virus"
            ? { respawn: VIRUS_BOX_RESPAWN }
            : {}),
        };
        // (a race together: the host decides, hub/race/hub-online-items.ts)
        this.powers = online
          ? new OnlinePowers(
              scene,
              // (a battle: the karts still in play only)
              race instanceof HubBattle ? race.active : racers,
              this.powerHost(race),
              this.itemsLink(race, online, player),
              options
            )
          : new Powers(
              scene,
              // (a battle: the karts still in play only)
              race instanceof HubBattle ? race.active : racers,
              this.powerHost(race),
              null,
              options
            );
        race.items = this.powers;
        if (race instanceof HubBattle) {
          const powers = this.powers;
          race.boxes = (at) => powers.availableBoxes(at);
        }
      }
      if (race instanceof HubBattle && !race.game) {
        // (a battle: the AIs' hearts over their karts)
        this.hearts = new HeartBadges(scene, opponents);
      }
      if (race instanceof HubBossFight) {
        // (its boss: made now, compiled with the race's objects)
        const wukong = race.wukong;
        if (race.foe instanceof SandSerpent) {
          this.serpentView = new SerpentView(scene, race.foe, (x, y) =>
            island.heightAt(x, y)
          );
        } else if (race.foe instanceof Guardian) {
          this.guardianView = new GuardianView(scene, race.foe, (x, y) =>
            island.heightAt(x, y)
          );
        } else if (isStand(race.foe)) {
          this.standsView = new StandsView(scene, race.foe, (x, y) =>
            island.heightAt(x, y)
          );
        } else if (race.foe instanceof Bourbeux && bourbeuxModel) {
          this.bourbeuxView = new BourbeuxView(
            scene,
            race.foe,
            bourbeuxModel,
            (x, y) => this.terrain?.heightAt(x, y) ?? 0,
            (x, y) => island.heightAt(x, y)
          );
        } else if (race.foe instanceof Kraken && krakenModels && this.water) {
          this.krakenStage = new KrakenStage(
            scene,
            race.foe,
            krakenModels,
            this.water,
            this.wind,
            this.terrain
          );
        } else if (race.foe instanceof AzureDragon && dragonModel) {
          this.dragonView = new AzureDragonView(
            scene,
            this.farScene,
            race.foe,
            dragonModel,
            island.heightAt(race.arena.x, race.arena.y)
          );
        } else if (race.foe instanceof Aigle && aigleModels) {
          this.aigleView = new AigleView(
            scene,
            race.foe,
            aigleModels,
            (x, y) => this.terrain?.heightAt(x, y) ?? 0
          );
        } else if (race.foe instanceof RoiChampignon && kingModels) {
          this.kingView = new RoiChampignonView(
            scene,
            race.foe,
            kingModels,
            (x, y) => island.heightAt(x, y)
          );
        } else if (race.foe instanceof Colosse && colosseModels) {
          this.colosseView = new ColosseView(
            scene,
            race.foe,
            colosseModels,
            (x, y) => island.heightAt(x, y)
          );
        } else if (race.foe instanceof TitanLave && titanModels) {
          this.titanView = new TitanLaveView(
            scene,
            race.foe,
            titanModels,
            (x, y) => island.heightAt(x, y),
            new Color().setRGB(
              island.info.lavaColor[0] / 255,
              island.info.lavaColor[1] / 255,
              island.info.lavaColor[2] / 255,
              LinearSRGBColorSpace
            )
          );
        } else if (race.foe instanceof Capitaine && capitaineModel) {
          this.capitaineView = new CapitaineView(
            scene,
            race.foe,
            capitaineModel,
            (x, y) => island.heightAt(x, y)
          );
        } else if (race.foe instanceof DjNeon && neonModels) {
          this.neonView = new DjNeonView(scene, race.foe, neonModels);
        } else if (race.foe instanceof Moissonneuse && harvestModels) {
          this.harvestView = new MoissonneuseView(
            scene,
            race.foe,
            harvestModels,
            (x, y) => island.heightAt(x, y)
          );
        } else if (race.foe instanceof Carpe && carpeModels) {
          this.carpeStage = new CarpeStage(
            scene,
            race.foe,
            carpeModels,
            this.kartClimb
          );
        } else if (wukong && wukongModels) {
          this.wukongView = new WukongView(
            scene,
            wukong,
            wukongModels,
            (x, y) => island.heightAt(x, y),
            (race.arena.perches?.length ?? 0) > 0
          );
        }
      }
      // Its volcano's eruptions, the bombs falling on its track (a race together:
      // the host's, the same for all: hub/race/hub-online-volcano.ts)
      if (course.volcano) {
        this.volcano = this.raceVolcano(scene, course.volcano, race, online);
      }
      this.startRaceMusic(course);
      this.oldDome?.dispose();
      this.oldDome = null;
      // (a race in the air, the Vaisseau alien's in its ship: walled by its own rails
      // and hull, no dome on the ground far under it — seen through the portholes;
      // dark under ground: a race in a pit, the toxic lab's)
      const inAir =
        startLevel !== undefined &&
        startLevel - island.heightAt(course.start.x, course.start.y) > AIR_RACE;
      const [bx0, by0, bx1, by1] = course.box;
      const pit = (island.info.pits ?? []).some(
        ([x0, y0, x1, y1]) => bx0 >= x0 && by0 >= y0 && bx1 <= x1 && by1 <= y1
      );
      this.dome =
        inAir || this.dragonView || deep
          ? null
          : new HubDome(
              scene,
              course.dome,
              // (sur la scène de DJ Néon, pas sur le toit dessous)
              (x, y) =>
                this.neonView
                  ? (this.terrain?.heightAt(x, y) ?? 0)
                  : island.heightAt(x, y),
              now,
              this.neonView ? DOME_NEON_LOOK : pit ? DOME_PIT_LOOK : DOME_LOOK,
              island.info.halls ?? [],
              // (une course : une barrière basse ; une arène, un boss : le grand mur)
              !(race instanceof HubBattle)
            );
      this.magnets = new Magnets(scene);
      void this.warm(this.raceAdded(scene, before));
      if (this.dragonView && this.renderer && this.farCamera) {
        void this.compileNodes(
          this.renderer,
          this.dragonView.farSea,
          this.farCamera,
          this.farScene,
          { everywhere: true }
        );
      }
      // (the items' effects made as the race goes, one of each: compiled now, hidden,
      // then removed)
      const samples = this.powers?.samples(player.x, player.y) ?? [];
      // (l'aimant qui repêche un kart : créé au premier, compilé là en pleine course)
      const magnet = this.magnets.sample();
      samples.push(magnet);
      for (const sample of samples) {
        scene.add(sample);
      }
      void this.warm(samples).then(() => {
        for (const sample of samples) {
          sample.removeFromParent();
          sample.geometry.dispose();
        }
      });
      // (le volcan du circuit : une bombe, ses marques, ses fumées ; gardées par lui)
      const volcanoSamples = this.volcano?.samples() ?? [];
      for (const sample of volcanoSamples) {
        scene.add(sample);
      }
      void this.warm(volcanoSamples).then(() => {
        for (const sample of volcanoSamples) {
          sample.removeFromParent();
        }
      });
      // (an arena's game's: a meteor, a ring under a kart, its puffs; their
      // geometries the game's own)
      const gameSamples =
        race instanceof HubBattle ? (race.game?.samples?.() ?? []) : [];
      for (const sample of gameSamples) {
        scene.add(sample);
      }
      void this.warm(gameSamples).then(() => {
        for (const sample of gameSamples) {
          sample.removeFromParent();
          sample.traverse((child) => {
            const material = (child as { material?: { dispose(): void } })
              .material;
            material?.dispose();
          });
        }
      });
      this.raceInput = null;
      this.raceResult.set(null);
      this.raceHud.set(this.race.hud(now));
      this.hudAt = 0;
      return true;
    } catch (error) {
      console.error(error);
      return false;
    } finally {
      this.raceStarting = false;
      this.raceComing.set(false);
      if (!this.race) {
        this.islandSky();
      }
    }
  }

  /** L'heure et la météo voulues par une course (une coupe composée) */
  private raceSky({ sky }: Rules) {
    if (!sky || (sky.hour === null && sky.weather === null)) {
      return;
    }
    this.clock.borrow(sky.hour, sky.weather);
  }

  /** La course rangée : l'heure et la météo de l'île reviennent */
  private islandSky() {
    this.clock.restore();
  }

  /**
   * The race left (finished, or given up from the pause menu): the opponents and the
   * dome removed, the kart back where it was when the race was launched, the island
   * driven freely again
   */
  endRace() {
    if (!this.race) {
      return;
    }
    const back = this.raceReturn;
    // (the dome sinks back into the ground)
    const dome = this.dome;
    this.dome = null;
    this.clearRace();
    if (dome && this.running) {
      // (left from the pause menu: from the pause's start, moved on when it ends)
      dome.sink(this.raceClock(performance.now()));
      this.oldDome?.dispose();
      this.oldDome = dome;
    } else {
      dome?.dispose();
    }
    const player = this.player;
    const dived = this.deepReturn;
    this.deepReturn = null;
    if (this.deep && dived && player && this.running) {
      const under = this.deep.active;
      this.deep.put(player, dived.u, dived.v, dived.way, dived.up);
      if (!under) {
        this.enterDeep();
      }
      this.hudAt = 0;
      return;
    }
    if (this.deep?.active && player && this.running) {
      this.leaveDeep(back ?? undefined, back?.rotation);
    }
    if (player && back && this.running) {
      const far = Math.hypot(player.x - back.x, player.y - back.y) > FAR_BACK;
      player.x = player.prevX = back.x;
      player.y = player.prevY = back.y;
      player.rotation = player.prevRotation = back.rotation;
      player.heading = back.rotation;
      this.terrain?.place(back.x, back.y, back.tunnel);
      if (back.h !== undefined) {
        this.terrain?.attend(back.h);
      }
      this.racerService.resetHeight(player);
      this.cameraGround = player.h;
      this.safe = { ...back };
      this.onPad = this.padAt(back.x, back.y);
      this.doors?.placed(back.x, back.y);
      this.chunks?.update(back.x, back.y, LOAD_BUILD_BUDGET);
      this.props?.update(back.x, back.y, true);
      if (far) {
        this.arriveFar();
      }
    }
    this.hudAt = 0;
  }

  /** The race run again from its grid (the results' « Rejouer ») */
  async retryRace(): Promise<boolean> {
    const race = this.race;
    // (a race together: run once)
    if (!race || this.online) {
      return false;
    }
    const { course, rules } = race;
    const back = this.raceReturn;
    const dived = this.deepReturn;
    // (levé avant de ranger la course : l'île d'un ami parti disparaîtrait entre les deux)
    this.raceComing.set(true);
    this.clearRace();
    // (battu sous la mer : à la surface le temps que le combat se prépare)
    if (race instanceof HubBossFight) {
      this.racerService.resetHeight(this.player);
    }
    let started = false;
    try {
      if (race instanceof HubBossFight) {
        // (the debug's arena made where the kart was: the same again)
        started = await this.startBoss(
          race.arena.id,
          false,
          this.bossArenas.includes(race.arena) ? null : race.arena
        );
      } else if (race instanceof HubBattle) {
        started = await this.startBattle(race.arena.id, rules);
      } else {
        started = await this.startRace(course.id, rules);
      }
    } finally {
      this.raceComing.set(false);
    }
    // (still back where the first one was launched from)
    if (started && back) {
      this.raceReturn = back;
      this.deepReturn = dived;
    }
    return started;
  }

  /** What a race together's objects need: whose kart is which, the network */
  private itemsLink(
    race: HubRace,
    online: HubOnlineRace,
    me: Racer
  ): OnlineItemsLink {
    return {
      host: online.host,
      me,
      idOf: (racer) => online.ids.get(racer),
      racerOf: (id) => online.racerOf(id),
      remote: (racer) => race.remotes.has(racer),
      send: (message, except) => this.multi.sendItem(message, except),
      place: (racer, place) => race.placeAt(racer, place),
    };
  }

  /** Une course en ligne qui tourne encore, la suivante déjà donnée (une coupe) */
  private outrun(online: HubOnlineRace): boolean {
    const setup = this.multi.raceSetup();
    return setup !== null && setup !== online.setup;
  }

  /** A race together's step: the others' karts followed, the host's AIs sent */
  private onlineTick(online: HubOnlineRace, race: HubRace, now: number) {
    if (this.outrun(online)) {
      return;
    }
    online.follow(race, now);
    const powers = this.powers;
    const back = (racer: Racer, resume: ResumeMessage) => {
      // (a guest back: its kart where the AI left it, its object as the host
      // knows it; an arena's Peinture: its whole floor)
      this.multi.sendResume(resume);
      if (powers instanceof OnlinePowers) {
        powers.resync(racer, now);
      }
      if (this.onlineArena) {
        this.multi.sendArena(this.onlineArena.fullPaint(), [resume.id]);
      }
    };
    for (const racer of online.watch(race, back, now)) {
      this.dropRacer(racer);
    }
    if (online.host && this.ticks % 4 === 0) {
      this.multi.publishAis(
        now,
        online.aiKarts(race, (racer) => this.kartState(racer, now))
      );
    }
    // (une coupe : l'arrivée comptée par l'hôte, quand tous y sont)
    if (
      online.host &&
      online.setup.settings.cup &&
      this.multi.cup.phase() === "race" &&
      this.ticks % 15 === 0
    ) {
      const order = online.cupOrder(race, now);
      if (order) {
        this.multi.cup.score(order);
      }
    }
    // (an arena's game: the host's state, its paint, its end told)
    const arena = this.onlineArena;
    if (arena?.host) {
      const news = arena.step(now);
      if (news.length > 0) {
        this.multi.sendArena(news);
      }
    }
  }

  /** An AI's kart as the others draw it (the host's): where its sprite is */
  private kartState(racer: Racer, now: number): KartState {
    const obj = racer.design?.obj;
    let flags = 0;
    if (racer.status === RacerStatus.drifting) {
      flags |=
        racer.driftDirection === RotateDirection.left
          ? KART_FLAGS.driftLeft
          : KART_FLAGS.driftRight;
    }
    if (obj && !obj.visible) {
      flags |= KART_FLAGS.hidden;
    }
    // (a heavy hit: its somersault's turn in place of the spin's)
    const flip = flipping(racer, now);
    if (flip) {
      flags |= KART_FLAGS.flip;
    }
    return packKart(
      now,
      racer.x,
      racer.y,
      obj ? obj.position.z - racer.zBeforeJump : racer.h,
      racer.rotation,
      racer.speed,
      flip
        ? (flipPose(racer, now).angle * 180) / Math.PI
        : spinTurn(racer, now),
      flags
    );
  }

  /** A race run together now */
  onlineRacing(): boolean {
    return this.online !== null;
  }

  /**
   * The party over in the middle of a game together (hub-online-arena.ts,
   * afterPartyEnd): a race finished alone (raceSolo); a guest's arena game stopped,
   * the kart back on the island ("island")
   */
  partyOver(): "solo" | "island" {
    const race = this.race;
    const online = this.online;
    if (!race || !online) {
      return "solo";
    }
    const then = afterPartyEnd({
      arena: race instanceof HubBattle,
      cup: !!online.setup.settings.cup,
      host: online.host,
      over: race.result !== null,
    });
    if (then === "island") {
      this.endRace();
    } else {
      this.raceSolo();
    }
    return then;
  }

  /**
   * The party over in the middle of a race together: the player finishes it alone
   * (the karts driven elsewhere gone; not started yet: its countdown now)
   */
  raceSolo() {
    const race = this.race;
    const online = this.online;
    if (!race || !online) {
      return;
    }
    for (const racer of race.remotes.keys()) {
      this.dropRacer(racer);
    }
    this.online = null;
    // (an arena's game: its own rules from now on)
    this.onlineArena = null;
    if (race instanceof HubBattle) {
      race.follower = false;
    }
    if (race.waiting) {
      race.go(performance.now() + COUNTDOWN_DURATION);
    }
  }

  /** A kart out of the race (its player back on the island, the party over) */
  private dropRacer(racer: Racer) {
    const race = this.race;
    if (!race || racer === this.player) {
      return;
    }
    race.drop(racer);
    this.online?.forget(racer);
    this.raceKarts.get(racer)?.dispose();
    this.raceKarts.delete(racer);
    if (racer.design) {
      racer.design.obj.removeFromParent();
      racer.design.material.map?.dispose();
      racer.design.material.dispose();
      racer.design = null;
    }
  }

  /**
   * The AIs filling a race together's grid (the host's): drivers other than the
   * players', their looks (a driver used again numbered)
   */
  pickAis(
    count: number,
    players: readonly string[]
  ): { name: string; look: KartLook }[] {
    const all = openPilots(this.drivers.drivers());
    const others = all.filter((driver) => !players.includes(driver.id));
    const first = all.find((driver) => players.includes(driver.id)) ?? all[0];
    const drivers = pickOpponents(
      others.length > 0 ? others : all,
      first,
      count
    );
    const looks = opponentLooks(first, drivers);
    return drivers.map((driver, i) => ({
      name: looks[i].name,
      look: { driver: driver.id, vehicle: "", gadget: "", tyres: "" },
    }));
  }

  /** The race's karts, its magnet, its dome and its checkpoints let go */
  private clearRace() {
    const race = this.race;
    this.race = null;
    this.islandSky();
    if (race instanceof HubBossFight) {
      race.release();
    }
    for (const racer of race?.racers ?? []) {
      this.features?.land(racer);
    }
    this.online = null;
    this.onlineArena = null;
    if (this.island) {
      this.island.zoneGrip = null;
    }
    // (an arena's game: its objects gone, its Geiger silent, the bomb's boost off)
    if (race instanceof HubBattle) {
      race.play(null);
      if (this.player) {
        this.racerService.setBonus(this.player, 1, 0);
      }
    }
    this.arenaView.clear();
    this.racerService.course = null;
    this.magnets?.dispose();
    this.magnets = null;
    this.dome?.dispose();
    this.dome = null;
    if (this.deep) {
      this.deep.race = null;
    }
    this.raceInput = null;
    this.raceReturn = null;
    this.abilities.loan.finish();
    this.raceLoan.set([]);
    this.drainArena();
    this.endWaves(race);
    this.raceHud.set(null);
    this.raceResult.set(null);
    this.raceIntro.set(false);
    this.raceSlipstream.set(0);
    this.raceThreats.set([]);
    this.raceSlipstreamBoost.set(0);
    // (the boxes, the objects and what they left on the road: gone with the race)
    this.powers?.dispose();
    this.powers = null;
    this.coins?.dispose();
    this.coins = null;
    this.volcano?.dispose();
    this.volcano = null;
    this.hearts?.dispose();
    this.hearts = null;
    this.serpentView?.dispose();
    this.serpentView = null;
    this.guardianView?.dispose();
    this.guardianView = null;
    this.standsView?.dispose();
    this.standsView = null;
    this.wukongView?.dispose();
    this.wukongView = null;
    this.bourbeuxView?.dispose();
    this.bourbeuxView = null;
    this.krakenStage?.dispose();
    this.krakenStage = null;
    this.carpeStage?.dispose();
    this.carpeStage = null;
    this.dragonView?.dispose();
    this.dragonView = null;
    this.aigleView?.dispose();
    this.aigleView = null;
    this.kingView?.dispose();
    this.kingView = null;
    this.colosseView?.dispose();
    this.colosseView = null;
    this.titanView?.dispose();
    this.titanView = null;
    this.capitaineView?.dispose();
    this.capitaineView = null;
    if (this.neonView) {
      this.neonView.dispose();
      this.neonView = null;
      this.kartClimb.crags.set(NEON_ID, []);
    }
    this.neonMusic?.stop();
    this.neonMusic = null;
    this.harvestView?.dispose();
    this.harvestView = null;
    const player = this.player;
    this.challengeMusic(null);
    this.podiumMusic(false);
    if (!race) {
      return;
    }
    // (its music stops: the island has none of its own, its sounds go on)
    this.audio.fadeSound(SoundKey.stageMusic, CHALLENGE_FADE);
    for (const kart of this.raceKarts.values()) {
      kart.dispose();
    }
    this.raceKarts.clear();
    for (const racer of race.racers) {
      if (racer !== player && racer.design) {
        racer.design.obj.removeFromParent();
        racer.design.material.map?.dispose();
        racer.design.material.dispose();
        racer.design = null;
      }
    }
    if (player) {
      // (the island driven freely: no laps, no fall left over; its driver's name
      // again after a race together)
      player.name = player.driver.name;
      player.checkpoint = null;
      player.nbCheckpoint = 0;
      player.turn = 0;
      player.finishTime = null;
      player.fallStart = -1;
      player.respawned = false;
      this.letGo(player);
      player.airborne = false;
      player.vz = 0;
      player.speed = 0;
      player.accelerationLevel = 0;
      player.knockX = 0;
      player.knockY = 0;
      player.difficulty = ROAM_CLASS;
      player.spinUntil = -1;
      player.safeUntil = -1;
      player.hearts = 0;
      this.kartSounds.reset();
      player.outAt = -1;
      clearItems(player);
      if (player.design) {
        player.design.obj.visible = true;
      }
    }
  }

  /**
   * A race's kart across a climbing lane's seam (the top of the gorge's wall): out
   * of its sheet onto the plateau, moved on the map and drawn where it was. Up only:
   * the wall is the track's way, a kart on the plateau is not taken back down it.
   */
  private raceSeam(racer: Racer): boolean {
    const walls = this.features?.antiGravity() ?? null;
    if (!walls || racer.airborne) {
      return false;
    }
    const jump = walls.seam(
      racer.x,
      racer.y,
      Math.sin(racer.angle) * racer.speed,
      Math.cos(racer.angle) * racer.speed,
      racer.h
    );
    if (!jump || (jump.h !== undefined && jump.h < racer.h)) {
      return false;
    }
    const h = racer.h;
    racer.x += jump.dx;
    racer.prevX += jump.dx;
    racer.y += jump.dy;
    racer.prevY += jump.dy;
    racer.lastDryX = racer.x;
    racer.lastDryY = racer.y;
    if (jump.h !== undefined) {
      this.terrain?.attend(jump.h);
    }
    this.racerService.resetHeight(racer);
    if (racer === this.player) {
      const dz = racer.h - h;
      this.cameraGround += dz;
      walls.rebase(jump.dx, jump.dy, dz);
    }
    return true;
  }

  /**
   * Where a race's kart is seen, for the mini-map (up the gorge's wall: on its
   * face, not in its sheet under the plateau)
   */
  raceSeen(racer: Racer): { x: number; y: number } {
    const at = this.features?.antiGravity()?.drawnAt(racer.x, racer.y, racer.h);
    return at ? { x: at[0], y: at[1] } : racer;
  }

  /** What a battle needs of the hub: a race's, its hearts popping, its bursts */
  private battleHost(): HubBattleHost {
    return {
      ...this.raceHost(),
      heartLost: (racer, now) => this.hearts?.lose(racer, now),
      knockedOut: (racer, now) => {
        this.powers?.burst(racer.x, racer.y, now);
        const player = this.player;
        if (player) {
          // (loin : encore un peu, c'est une nouvelle de la partie)
          this.playGame(
            "course-ko",
            Math.max(0.3, itemVolume(racer.x - player.x, racer.y - player.y))
          );
        }
      },
    };
  }

  /**
   * The boss HUD's « Touchable » sights (their elements: `bossTargetSlots`, one per
   * body: Wukong's clones in phase 4), over where the missiles go on the boss (the
   * serpent's head out of the sand, Wukong's chest) on the screen while it can be
   * hurt, hidden otherwise; its help bubble (`bossBubbleSlot`) over its head; Wukong's
   * vanished clone's tag (`bossTagSlot`)
   */
  bossTargetSlots: HTMLElement[] = [];
  bossBubbleSlot: HTMLElement | null = null;
  bossTagSlot: HTMLElement | null = null;
  /**
   * The player's hearts' arc (shared/hearts-arc) over the kart's pilot on the screen:
   * a boss fight's (`bossHeartsSlot`, kept over the boss's gauge: `bossHeartsFloor`),
   * a Bataille's (`battleHeartsSlot`, the arena's HUD's); placed by `heartsArc`
   */
  bossHeartsSlot: HTMLElement | null = null;
  bossHeartsFloor: HTMLElement | null = null;
  battleHeartsSlot: HTMLElement | null = null;
  private readonly heartsArc = new HeartsArcPlacer();
  private readonly bossTargetAt = new Vector3();

  private aimBossTarget(race: HubBossFight, now: number) {
    const foe = race.foe;
    const weak = !race.outcome && foe.weak(now);
    const targets = weak
      ? (foe.weakTargets?.(now) ?? [foe.target()].filter((t) => t !== null))
      : [];
    for (const [i, slot] of this.bossTargetSlots.entries()) {
      this.placeOnScreen(slot, targets[i] ?? null);
    }
    this.placeOnScreen(
      this.bossBubbleSlot,
      race.outcome || !foe.bubble(now) ? null : foe.anchor()
    );
    this.placeOnScreen(
      this.bossTagSlot,
      race.outcome ? null : (foe.tag?.(now) ?? null)
    );
    this.placeHeartsArc(
      this.bossHeartsSlot,
      race.playerMaxHp,
      !race.outcome,
      this.bossHeartsFloor
    );
  }

  /**
   * The player's hearts' arc over its kart's pilot (its anchor: a bit over its head),
   * `count` hearts, hidden when not `shown`; kept over `floor` (the HUD under it)
   */
  private placeHeartsArc(
    slot: HTMLElement | null,
    count: number,
    shown: boolean,
    floor: HTMLElement | null = null
  ) {
    if (!slot) {
      return;
    }
    const camera = this.camera;
    const renderer = this.renderer;
    const player = this.player;
    const obj = player?.design?.obj;
    if (!shown || !player || !obj || !camera || !renderer) {
      this.heartsArc.hide(slot);
      return;
    }
    // (the 3D kart's top, its pilot's head; a sprite's: about its width)
    const top = this.kart3d.heightOver(player, 1);
    const head =
      (Number.isNaN(top)
        ? player.driver.stats.width * HEARTS_SPRITE_TOP
        : top) + HEARTS_OVER_HEAD;
    this.heartsArc.place(
      slot,
      camera,
      renderer.domElement.getBoundingClientRect(),
      obj.position.x,
      obj.position.y,
      obj.position.z + head,
      count,
      floor ? floor.getBoundingClientRect().top : null
    );
  }

  /** An element of the HUD over a point of the arena (`z` over its ground), hidden: null */
  private placeOnScreen(
    slot: HTMLElement | null,
    point: { x: number; y: number; z: number; floor?: number } | null
  ) {
    const camera = this.camera;
    const renderer = this.renderer;
    if (!slot) {
      return;
    }
    if (!point || !camera || !renderer || !this.island) {
      slot.style.visibility = "hidden";
      return;
    }
    // (le Dragon azur, dans le ciel : au-dessus du milieu de son arène)
    const over = this.dragonView ? this.bossFight()?.arena : null;
    const at = this.bossTargetAt
      .set(
        point.x,
        -point.y,
        (point.floor ??
          this.island.heightAt(over?.x ?? point.x, over?.y ?? point.y)) +
          this.arenaLift(point.x, point.y) +
          point.z
      )
      .project(camera);
    if (at.z > 1) {
      slot.style.visibility = "hidden";
      return;
    }
    const canvas = renderer.domElement.getBoundingClientRect();
    const px = canvas.left + (at.x + 1) * 0.5 * canvas.width;
    const py = canvas.top + (1 - at.y) * 0.5 * canvas.height;
    slot.style.transform = `translate(${px.toFixed(1)}px, ${py.toFixed(1)}px)`;
    slot.style.visibility = "visible";
  }

  /** A boss fight's: the boss's blows through the objects' rules, its sounds */
  private bossHost(): HubBossHost {
    return {
      ...this.raceHost(),
      strike: (racer, now, heavy, from) => {
        const race = this.race;
        if (this.powers) {
          return this.powers.hit(racer, now, HIT_SPIN, null, {
            heavy,
            from: from ?? undefined,
          });
        }
        if (race instanceof HubBossFight) {
          spinKart(racer, now);
          race.playerHit(now, heavy);
        }
        return true;
      },
      groundAt: (x, y) => this.island?.heightAt(x, y) ?? 0,
      // (la fin du Colosse de givre : le kart ferré)
      lendStuds: (on) => this.studs.lend(this.abilities.set.lent, on),
      // (la fin du Roi champignon : le kart minuscule, progression/kart-shrink.ts)
      lendShrink: (on) => this.shrinking.shrink.lend(on, LENT_SCALE),
      jumpCue: () => {
        if (!this.silent) {
          this.audio.synth(playJumpCue);
        }
      },
      bossEvents: (events: BossEvents, now: number) => {
        if (this.race instanceof HubBossFight) {
          if (this.race.foe instanceof SandSerpent) {
            this.serpentSounds(events as SerpentEvents);
          } else if (
            this.race.foe instanceof Guardian ||
            isStand(this.race.foe)
          ) {
            this.preludeSounds(events as GuardianEvents & StandEvents);
          } else if (this.race.wukong) {
            this.wukongMoves(events as WukongEvents);
          } else if (this.race.foe instanceof Bourbeux) {
            this.slimeMoves(this.race.foe, events as BourbeuxEvents);
          } else if (this.race.foe instanceof Kraken) {
            this.krakenMoves(this.race.foe, events as KrakenEvents);
          } else if (this.race.foe instanceof AzureDragon) {
            this.dragonView?.moved(events as DragonEvents);
            for (const shot of dragonShots(events as DragonEvents)) {
              this.playGame(shot.id, shot.volume, shot.rate);
            }
          } else if (this.race.foe instanceof Aigle) {
            this.eagleMoves(this.race.foe, events as AigleEvents);
          } else if (this.race.foe instanceof RoiChampignon) {
            this.kingMoves(this.race.foe, events as KingEvents);
          } else if (this.race.foe instanceof Colosse) {
            this.colosseMoves(this.race.foe, events as ColosseEvents);
          } else if (this.race.foe instanceof TitanLave) {
            this.titanMoves(this.race.foe, events as TitanEvents);
          } else if (this.race.foe instanceof Capitaine) {
            this.captainMoves(this.race.foe, events as CapitaineEvents, now);
          } else if (this.race.foe instanceof DjNeon) {
            this.neonMoves(this.race.foe, events as NeonEvents, now);
          } else if (this.race.foe instanceof Moissonneuse) {
            this.harvestMoves(this.race.foe, events as MoissonneuseEvents);
          } else if (this.race.foe instanceof Carpe) {
            this.carpeMoves(this.race.foe, events as CarpeEvents, now);
          }
        }
      },
    };
  }

  /** L'eau d'une arène de boss au-dessus (ou au-dessous) du sol de l'île, 0 : aucune */
  private arenaLift(x: number, y: number): number {
    return (
      this.arenaWater?.flood.rise(x, y) ?? this.krakenStage?.lift(x, y) ?? 0
    );
  }

  /** Le Kraken : ses éclaboussures, ses bruits (kraken-sounds.ts) */
  private krakenMoves(foe: Kraken, events: KrakenEvents) {
    this.krakenStage?.moved(events);
    if (events.dived) {
      // (behind the veil: the camera under the sea at once, with the kart)
      this.cameraGround = -DIVE_FROM;
    }
    const player = this.player;
    if (this.silent || !player) {
      return;
    }
    const volume = Math.max(
      0.35,
      itemVolume(foe.x - player.x, foe.y - player.y)
    );
    for (const kind of krakenSoundsOf(events)) {
      const take = krakenTake(kind);
      if (take) {
        this.playGame(take.id, (take.volume ?? 1) * volume, take.rate);
      } else {
        this.audio.synth((ctx, out) => playKrakenSound(kind, ctx, out, volume));
      }
    }
  }

  /** Bourbeux's moves: his jelly shaken, his splashes; his sounds (synthesised) */
  private slimeMoves(foe: Bourbeux, events: BourbeuxEvents) {
    this.bourbeuxView?.moved(events);
    const player = this.player;
    if (this.silent || !player) {
      return;
    }
    const volume = Math.max(
      0.35,
      itemVolume(foe.x - player.x, foe.y - player.y)
    );
    const now = foe.clock;
    const kinds: [boolean, SlimeSoundKind][] = [
      [!!events.split, "burst"],
      [!!events.squashed, "squish"],
      [!!events.merged, "melt"],
      [!!events.thud, "land"],
      [events.flooding, "flood"],
      [events.surged, "surge"],
      [events.stirred, "whirl"],
      [events.crouched, "crouch"],
      [events.landed, "land"],
      [events.gulping, "gulp"],
      [events.swelling, "swell"],
      [events.burst || events.died, "burst"],
      [events.splashed, "splash"],
      [events.melted, "melt"],
      [events.bubbling, "bubbles"],
      [events.rose, "rise"],
      [events.phaseUp, "roar"],
      [this.slimeHeard < foe.absorbedAt, "absorb"],
      [this.slimeHeard < foe.hurtAt, "hurt"],
    ];
    this.slimeHeard = now;
    for (const [heard, kind] of kinds) {
      if (heard) {
        this.audio.synth((ctx, out) => playSlimeSound(kind, ctx, out, volume));
      }
    }
  }

  /** The eagle's moves: its dust, its feathers; its sounds (assets/sfx/jeu) */
  private eagleMoves(foe: Aigle, events: AigleEvents) {
    this.aigleView?.moved(events);
    const player = this.player;
    if (!player) {
      return;
    }
    const volume = Math.max(
      0.4,
      itemVolume(foe.x - player.x, foe.y - player.y)
    );
    const heard = (on: boolean, id: GameSoundId, loud = 1) => {
      if (on) {
        this.playGame(id, loud);
      }
    };
    heard(events.died, "aigle-meurt");
    heard(events.hurt && !events.died, "aigle-blesse");
    heard(events.cried && !events.hurt, "aigle-cri");
    heard(events.marked, "aigle-ombre");
    heard(events.dove, "aigle-pique", volume);
    heard(events.slammed, "aigle-serres", volume);
    heard(events.landed, "aigle-pose", volume);
    heard(events.flapped, "aigle-ailes", volume);
    heard(events.rising, "aigle-souffle");
    heard(events.blew, "aigle-rafale");
    heard(events.stoned, "aigle-pierres");
  }

  /**
   * Le Roi champignon : ses spores, ses sursauts ; ses bruits, tous repris d'ailleurs en
   * attendant les siens (le champignon à rebonds, la gelée de Bourbeux)
   */
  private kingMoves(foe: RoiChampignon, events: KingEvents) {
    this.kingView?.moved(events);
    const player = this.player;
    if (this.silent || !player) {
      return;
    }
    // (trois rois : le bruit ne dit pas lequel est le vrai)
    const { x, y } = foe.kings.length > 1 ? foe.arena : foe.real;
    const far = Math.max(0.4, itemVolume(x - player.x, y - player.y));
    for (const shot of kingShots(events, foe.phaseShown)) {
      const volume = (shot.volume ?? 1) * (shot.near ? 1 : far);
      this.playGame(shot.id, volume, shot.rate, shot.delay);
    }
  }

  /** Le Colosse de givre : ses éclats, sa neige, ses bruits (colosse-sounds.ts) */
  private colosseMoves(foe: Colosse, events: ColosseEvents) {
    this.colosseView?.moved(events);
    const player = this.player;
    if (this.silent || !player) {
      return;
    }
    const far = Math.max(0.4, itemVolume(foe.x - player.x, foe.y - player.y));
    for (const shot of colosseShots(events)) {
      const volume = (shot.volume ?? 1) * (shot.near ? 1 : far);
      this.playGame(shot.id, volume, shot.rate, shot.delay);
    }
  }

  /** La Moissonneuse : ses éclats ; ses bruits (moissonneuse-sounds.ts) */
  private harvestMoves(foe: Moissonneuse, events: MoissonneuseEvents) {
    this.harvestView?.moved(events);
    const player = this.player;
    if (this.silent || !player) {
      return;
    }
    const far = Math.max(0.4, itemVolume(foe.x - player.x, foe.y - player.y));
    for (const shot of harvestShots(events)) {
      const volume = (shot.volume ?? 1) * (shot.near ? 1 : far);
      this.playGame(shot.id, volume, shot.rate, shot.delay);
    }
  }

  /** Le Titan de lave : ses éclats, ses tremblements ; ses bruits (titan-sounds.ts) */
  private titanMoves(foe: TitanLave, events: TitanEvents) {
    this.titanView?.moved(events);
    const player = this.player;
    if (this.silent || !player) {
      return;
    }
    for (const shot of titanShots(events, foe)) {
      const at = shot.at;
      const far = at
        ? Math.max(
            0.35,
            itemVolume(
              foe.arena.x + at.x - player.x,
              foe.arena.y + at.y - player.y
            )
          )
        : 1;
      this.playGame(shot.id, (shot.volume ?? 1) * far, shot.rate, shot.delay);
    }
  }

  /** Le Capitaine fantôme : ses éclats ; ses bruits (capitaine-sounds.ts) */
  private captainMoves(foe: Capitaine, events: CapitaineEvents, now: number) {
    this.capitaineView?.moved(events, now);
    const player = this.player;
    if (this.silent || !player) {
      return;
    }
    for (const { id, volume, rate, delay, at } of capitaineShots(events, foe)) {
      const far = at
        ? Math.max(0.4, itemVolume(at.x - player.x, at.y - player.y))
        : 1;
      this.playGame(id, (volume ?? 1) * far, rate, delay);
    }
  }

  /** DJ Néon : ses éclats ; ses bruits (dj-neon-sounds.ts) */
  private neonMoves(foe: DjNeon, events: NeonEvents, now: number) {
    this.neonView?.moved(events, now);
    const player = this.player;
    if (this.silent || !player) {
      return;
    }
    for (const { id, volume, rate, delay, at } of neonShots(events, foe)) {
      const dx = foe.arena.x + (at?.x ?? 0) - player.x;
      const dy = foe.arena.y + (at?.y ?? 0) - player.y;
      const far = at ? Math.max(0.45, itemVolume(dx, dy)) : 1;
      this.playGame(id, (volume ?? 1) * far, rate, delay);
    }
  }

  /** La Carpe céleste : ses gerbes ; ses bruits (carpe-sounds.ts) */
  private carpeMoves(foe: Carpe, events: CarpeEvents, now: number) {
    const shots = this.carpeStage?.moved(events, now) ?? [];
    const player = this.player;
    if (this.silent || !player) {
      return;
    }
    for (const { id, volume, rate, delay, at } of shots) {
      const dx = foe.arena.x + (at?.x ?? 0) - player.x;
      const dy = foe.arena.y + (at?.y ?? 0) - player.y;
      const far = at ? Math.max(0.4, itemVolume(dx, dy)) : 1;
      this.playGame(id, (volume ?? 1) * far, rate, delay);
    }
  }

  /** Sa musique, sur l'horloge du combat (neon-track.ts) ; elle retombe à la fin */
  private renderNeon(race: HubRace, now: number) {
    const foe = race instanceof HubBossFight ? race.foe : null;
    if (!(foe instanceof DjNeon)) {
      return;
    }
    this.neonView?.render(now, this.player);
    if ((race as HubBossFight).outcome) {
      this.neonMusic?.stop();
      return;
    }
    if (this.paused || this.silent) {
      this.neonMusic?.hold();
      return;
    }
    if (!this.neonMusic) {
      const output = this.audio.musicOutput();
      this.neonMusic =
        output &&
        new NeonTrack(
          output.ctx,
          output.out,
          this.audio.wholeMusic(NEON_TRACK_MUSIC),
          RACE_VOLUME,
          NEON_LOOP
        );
      this.radio.library.heardTrack("dj-neon");
    }
    this.neonMusic?.tick(foe, now);
  }

  /** The slime's last blows and absorbed objects already heard (its clock) */
  private slimeHeard = 0;

  /**
   * Wukong's moves heard: no sounds of their own yet (audio.service.ts untouched),
   * their hooks here
   */
  private wukongMoves(events: WukongEvents) {
    // The hooks, by event (by its distance to the kart: itemVolume, as the serpent's):
    // - events.cast: his cast, the bolts' crackle as their zones show (Wukong.bodies'
    //   `spell`: "bolts", "burn", "spikes", "boulders")
    // - events.bolts: the thunder, at the nearest bolt
    // - events.ready: his staff raised, a metal ring; events.swing: its swoosh
    // - events.perched: landing on the bamboo, its creak; events.landed: on the ground
    // - events.phase: his roar as a phase begins; events.split: his clones out of him
    // - events.burns: the embers catching (a whoosh of fire, then their crackle while
    //   Wukong.burns lasts); events.burn: the kart burnt (a sizzle)
    // - events.spikes: the rock spikes bursting out (a crack of stone)
    // - events.boulders: the boulders bursting (the serpent's rocks' blast)
    // - events.teleport, events.swap: a puff of smoke; events.vanish: a clone gone
    //   (a magic pop)
    // - events.rock (the kart hit) and a parry (WukongBody.parriedAt): their own later
    void events;
  }

  /**
   * The prelude's fights heard (the serpent's sounds, serpent-sounds.ts: no new ones):
   * the Guardian's rumble as it gathers, its fists' blast, its rocks, its charge's
   * blow; the range's cannon, its balls landing
   */
  private preludeSounds(events: GuardianEvents & StandEvents) {
    const race = this.race;
    if (!(race instanceof HubBossFight) || this.silent) {
      return;
    }
    const player = race.player;
    const foe = race.foe;
    const heard = (kind: SerpentSoundKind, at: { x: number; y: number }) => {
      const volume = Math.max(
        0.35,
        itemVolume(at.x - player.x, at.y - player.y)
      );
      this.audio.synth((ctx, out) => playSerpentSound(kind, ctx, out, volume));
    };
    if (foe instanceof Guardian) {
      if (events.windup || events.phaseUp) {
        heard("rumble", foe);
      }
      if (events.slammed || events.crashed) {
        heard("emerge", foe);
      }
      if (events.thrown || events.landed) {
        heard("rocks", foe);
      }
      if (events.stomped) {
        heard("dive", foe);
      }
      if (events.heavy) {
        heard("bite", player);
      }
    } else if (isStand(foe)) {
      if (events.fired && foe instanceof TomatoCannon) {
        heard("rocks", foe.cannon);
      }
      if (events.landed) {
        heard("dive", player);
      }
    }
  }

  /**
   * The serpent's moves heard (by their distance to the kart: its rumble under the
   * sand, its burst out with its rocks, its dive back, its bite) and seen (sand thrown
   * up where it comes out and dives)
   */
  private serpentSounds(events: SerpentEvents) {
    const race = this.race;
    if (!(race instanceof HubBossFight)) {
      return;
    }
    const serpent = race.serpent;
    if (events.emerged) {
      this.serpentView?.burst(serpent.exit.x, serpent.exit.y, true);
    }
    if (events.dived) {
      this.serpentView?.burst(serpent.dive.x, serpent.dive.y, false);
    }
    if (this.silent) {
      return;
    }
    const player = race.player;
    const heard = (kind: SerpentSoundKind, at: { x: number; y: number }) => {
      const volume = Math.max(
        0.35,
        itemVolume(at.x - player.x, at.y - player.y)
      );
      this.audio.synth((ctx, out) => playSerpentSound(kind, ctx, out, volume));
    };
    if (events.warned) {
      heard("rumble", serpent.exit);
    }
    if (events.emerged) {
      heard("emerge", serpent.exit);
      heard("rocks", serpent.exit);
    }
    if (events.dived) {
      heard("dive", serpent.dive);
    }
    if (events.heavy) {
      heard("bite", player);
    }
  }

  /** What the race needs of the hub: the karts' physics on the island */
  private raceHost(): HubRaceHost {
    const island = this.island;
    return {
      applyActions: (racer, actions) => this.applyActions(racer, actions),
      updateHeight: (racer, now) => this.updateHeight(racer, now),
      resetHeight: (racer, level) => {
        // (put down on the racing line: in tunnels crossing, on the one it faces
        // along; on the gorge's wall's sheet under the plateau, at its height)
        if (level === undefined) {
          this.terrain?.attendAlong(racer.x, racer.y, racer.rotation);
        } else {
          this.terrain?.attend(level);
        }
        this.racerService.resetHeight(racer);
      },
      seam: (racer) => this.raceSeam(racer),
      flying: (racer) => this.features?.flying(racer) ?? false,
      cancelDrift: (racer) => this.racerService.cancelDrift(racer),
      honk: () => this.audio.synth((ctx, out) => playHonkSound(ctx, out)),
      bumped: (a, b, impulse) => {
        if (
          (a === this.player || b === this.player) &&
          impulse > BUMP_HEARD &&
          this.kartSounds.hit()
        ) {
          this.playGame("kart-karts", Math.min(1, 0.4 + impulse));
        }
      },
      stalled: () => this.playGame("kart-cale"),
      starlit: this.starlitAt,
      splashed: (racer) => {
        if (
          racer === this.player &&
          (this.terrain?.waterDepth(racer.x, racer.y) ?? 0) > 0
        ) {
          this.playGame("kart-plouf");
        }
      },
      push: (racer, dx, dy) => {
        if (racer === this.player && this.kartClimb.push(dx, dy)) {
          return;
        }
        this.terrain?.attend(racer.h);
        // (in short steps: a blast's knock and a bump's in the same tick may be
        // longer than a deck's rail is wide, and took the kart through it)
        const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) / PUSH_STEP));
        for (let k = 0; k < steps; k++) {
          this.racerService.push(racer, dx / steps, dy / steps);
        }
      },
      setBonus: (racer, amount, duration) =>
        this.racerService.setBonus(racer, amount, duration),
      // (its AIs careful before the circuit's traps, as in the races)
      aiActions: (racer, actions) =>
        this.features?.aiActions(racer, actions) ?? actions,
      playerActions: () => {
        // (a race together in the pause: it goes on, the kart without its keys)
        this.raceInput = this.paused ? NO_ACTIONS : this.controls.getAction();
        return this.raceInput;
      },
      playerAim: () => (this.paused ? null : this.controls.aimPointer()),
      startThrottle: () => !this.paused && this.controls.startThrottle(),
      heightAt: (x, y) => this.terrain?.heightAt(x, y) ?? 0,
      ground: (x, y) => this.terrain?.ground(x, y) ?? 0,
      // (the lava, the bottom of a circuit's gulf: the kart put back on the line at
      // once; the water: once sunk under, `sink`)
      isWater: (x, y) =>
        ((this.terrain?.isWater(x, y) ?? false) &&
          this.terrain.waterDepth(x, y) === 0) ||
        this.inPit(x, y),
      sink: (racer) => this.racerService.sink(racer),
      // (Lava Works' rising lava over its low lane, at the race's time)
      flooded: (x, y, t) =>
        this.underLava(x, y, this.lavaRise?.at(t, this.lavaForced) ?? null),
      dryFor: (t) => this.lavaRise?.at(t, this.lavaForced).dryFor ?? Infinity,
      // (in a tunnel's tube: its floor a road, the peak over it none)
      // (nor on a climbing lane's sheet: the track up the gorge's wall; nor on a
      // deck or a platform: a roadway over the void, the gorge's viaducts and lacets)
      isRoad: (x, y) =>
        island.isRoad(x, y) ||
        this.waveView !== null ||
        tinyRoad(x, y) ||
        fairRoad(x, y) ||
        (this.terrain?.sheltered(x, y) ?? false) ||
        (this.terrain?.overlaid(x, y) ?? false) ||
        (this.terrain?.perchedAt(x, y) ?? false),
      settle: (racer) => {
        this.terrain?.attend(racer.h);
        // (an anti-gravity wall's top: slid back down, as the island's kart)
        this.features
          ?.antiGravity()
          ?.settle(racer, (x, y) => !this.racerService.blocked(racer, x, y));
      },
      // (up the gorge's wall: on its face, where it is drawn; the magnet takes it
      // from there, not from its sheet under the plateau)
      drawn: (racer) =>
        this.features?.antiGravity()?.drawnPlace(racer.x, racer.y, racer.h) ??
        null,
      carried: (racer, now) => {
        if (racer.design?.obj) {
          this.magnets?.start(racer.design.obj, now);
        }
        if (racer === this.player) {
          this.playGame("kart-aimant");
        }
        if (!racer.ai) {
          this.audio.stopSound(SoundKey.drift);
        }
      },
    };
  }

  /**
   * A race's volcano on the island (world/volcano.ts): its lake the island's own lava
   * (its height the ground's in the crater, its rim `rise` over it), its bombs' marks
   * laid on the relief; a bomb spins out the karts round it (a shield takes it). A
   * race together: the host draws the eruptions and tells the guests, who play
   * them; each kart's bombs judged on its own player's side (as the traps)
   */
  private raceVolcano(
    scene: Scene,
    volcano: HubRaceVolcano,
    race: HubRace,
    online: HubOnlineRace | null
  ): Volcano {
    const heightAt = (x: number, y: number) =>
      this.terrain?.heightAt(x, y) ?? 0;
    const { rise, ...config } = volcano;
    const lavaHeight = heightAt(volcano.x, volcano.y);
    return new Volcano(
      scene,
      { ...config, lavaHeight, rimHeight: lavaHeight + rise },
      {
        heightAt,
        hit: (racer, now) => {
          if (this.powers instanceof OnlinePowers) {
            this.powers.trapHit(racer, now, HIT_SPIN);
          } else if (this.powers) {
            this.powers.hit(racer, now, HIT_SPIN);
          } else if (!race.remotes.has(racer)) {
            spinKart(racer, now);
          }
        },
        ...(online?.host
          ? {
              erupted: (eruption) =>
                this.multi.sendEruption(eruptMessage(eruption, race.startTime)),
            }
          : {}),
      },
      {
        lake: false,
        relief: true,
        puffs: VOLCANO_PUFFS,
        remote: !!online && !online.host,
        lead: online?.host ? ERUPTION_LEAD : 0,
      }
    );
  }

  /**
   * What the race's objects need of the hub (world/powers.ts): the island's relief
   * under them, its walls and the dome (nothing flies through), the race's standings
   */
  private powerHost(race: HubRace): PowerHost {
    const heightAt = (x: number, y: number) =>
      this.terrain?.heightAt(x, y) ?? 0;
    const isWall = (x: number, y: number) =>
      race.outside(x, y) ||
      (!!this.terrain &&
        this.terrain.ground(x, y) <= WALL &&
        !this.terrain.isWater(x, y));
    // (off the lane on the gorge's wall's sheet: its borders)
    const offLane = (x: number, y: number, level: number) =>
      this.features?.antiGravity()?.offLane(x, y, level) ?? false;
    const city = race instanceof CityRace ? this.deep : null;
    return {
      // (`level`: an object's own, where Valhalla's two tunnels cross: its floor)
      heightAt: (x, y, level) => {
        if (city) {
          return cityLevel(x, y, level, city.heightAt(x, y));
        }
        return level === undefined || !this.terrain
          ? heightAt(x, y)
          : this.terrain.at(level, () => heightAt(x, y));
      },
      isWall: (x, y, level) => {
        if (city) {
          const h = (level ?? race.player.h) + 4;
          return (
            race.outside(x, y) ||
            city.heightAt(x, y) > h ||
            !!city.water.solid?.(x, y, h)
          );
        }
        return level === undefined || !this.terrain
          ? isWall(x, y)
          : this.terrain.at(level, () => isWall(x, y)) || offLane(x, y, level);
      },
      barrier: (x, y) => race.outside(x, y),
      clears: (x, y, h) => this.terrain?.passOver?.(x, y, h) ?? false,
      // (the island's banks, traps and walls: a shooting star bounces off them)
      obstacle: (racer, x, y) =>
        city
          ? !!city.water.solid?.(x, y, racer.h)
          : (this.racerService.obstacle?.(racer, x, y) ?? false),
      setBonus: (racer, amount, duration) =>
        this.racerService.setBonus(racer, amount, duration),
      push: (racer, dx, dy) => race.push(racer, dx, dy),
      rankOf: (racer) => race.rankOf(racer),
      kept: (racer) => {
        if (racer === this.player) {
          this.powerKept.update((count) => count + 1);
        }
      },
      // (a boss fight: a hit takes health points, its own boxes)
      ...(race instanceof HubBossFight
        ? {
            onHit: (racer: Racer, now: number) => {
              if (racer === race.player) {
                race.playerHit(now, racer.flipAt === now);
              }
            },
            // (the fight's own now: the prelude's range, missiles then shields)
            // (la Loterie : les voisins tirent comme en course)
            draw: (racer: Racer) =>
              racer === race.player
                ? drawBossPower(
                    race.boss,
                    Math.random,
                    race.foe.powers?.() ?? null
                  )
                : null,
          }
        : {}),
      // (a battle: a hit takes a heart; "crazy" objects: attacks only)
      ...(race instanceof HubBattle
        ? {
            onHit: (racer: Racer, now: number, by: Racer | null) =>
              race.hit(racer, by, now),
            // (its game's objects first: the Épidémie's boosts and potion)
            ...islandGamePowers(
              race,
              race.rules.battle?.crazy ? () => drawCrazy() : undefined
            ),
          }
        : {}),
      swap: (a, b) => {
        // (a race together: the host's swaps only, told to the guests swapped)
        if (this.online && !this.online.host) {
          return;
        }
        race.swap(a, b);
        if (this.powers instanceof OnlinePowers) {
          this.powers.swapped(a);
          this.powers.swapped(b);
        }
      },
      sound: (kind) => {
        const key = powerSound(kind);
        if (key !== null && !this.silent) {
          const sound = ITEM_SOUNDS[key];
          this.audio.playFile(sound.url, sound.volume);
        }
      },
      eye: () => this.camera?.position ?? null,
      itemSound: (kind, x, y, heardBy) => {
        const volume = itemHeard(x, y, race.player, heardBy);
        if (volume > 0 && !this.silent) {
          const sound = ITEM_SOUNDS[kind];
          this.audio.playFile(sound.url, sound.volume * volume);
        }
      },
    };
  }

  /**
   * The circuit's own music (its race's on its map), from the countdown to the
   * player's finish or the race left; the settings' volumes are the audio service's
   */
  private startRaceMusic(course: HubRaceCourse) {
    this.audio.stopSound(SoundKey.stageFailed);
    this.audio.stopSound(SoundKey.stageSuccess);
    const music = raceSound(course);
    if (!music) {
      this.audio.stopSound(SoundKey.stageMusic);
      return;
    }
    this.bossGallops = false;
    this.podium = false;
    this.radio.library.heardFile(music.url);
    this.audio.setSound(SoundKey.stageMusic, music);
    // (from its start, at its own speed, a race run again too)
    this.audio.stopSound(SoundKey.stageMusic);
    this.audio.setTempo(SoundKey.stageMusic, 1);
    this.audio.playSound(SoundKey.stageMusic);
    if (this.paused) {
      this.audio.pauseSound(SoundKey.stageMusic);
    }
  }

  /** Un objet arrive : sa bulle à l'écran, la musique baissée un instant sous l'alarme */
  private warn(race: HubRace, now: number) {
    const threats =
      this.powers && !race.result
        ? shownThreats(this.powers.threatsTo(race.player, now))
        : [];
    if (threats.length > 0 && this.raceThreats().length === 0 && !this.silent) {
      this.audio.duckSound(SoundKey.stageMusic, THREAT_DUCK);
    }
    this.raceThreats.set(threats);
    if (this.incoming.update(threats, now)) {
      this.playItem("incoming");
    }
  }

  /** Un son d'objet pour le joueur, à son volume (muet quand le jeu l'est) */
  private playItem(kind: ItemSoundKind) {
    if (!this.silent) {
      const { url, volume } = ITEM_SOUNDS[kind];
      this.audio.playFile(url, volume);
    }
  }

  /** La musique du podium est lancée */
  private podium = false;

  /**
   * Le podium d'une coupe à l'écran (cup-board, cup-table) : sa musique prend la place
   * de celle de la course ; l'écran quitté, elle s'éteint
   */
  podiumMusic(on: boolean) {
    if (on) {
      this.podium = true;
      this.radio.library.heardFile(PODIUM_MUSIC);
      this.audio.swapSound(
        SoundKey.stageMusic,
        soundOfFile(PODIUM_MUSIC),
        1,
        1.8
      );
    } else if (this.podium) {
      this.podium = false;
      this.audio.fadeSound(SoundKey.stageMusic, CHALLENGE_FADE);
    }
  }

  /** Une fin d'épreuve : son petit thème, puis sa musique tant que le joueur attend */
  private endMusic(end: keyof typeof END_MUSIC) {
    this.radio.library.heardFile(END_MUSIC[end]);
    this.audio.swapSound(SoundKey.stageMusic, soundOfFile(END_MUSIC[end]), 0.5);
  }

  /** Les dernières phases d'un boss : « Marche » laisse la place à « Galop » */
  private bossMusic(fight: HubBossFight) {
    const { phase, phases } = fight.foe;
    if (
      !this.bossGallops &&
      !fight.over &&
      phase * 2 >= phases &&
      fight.course.music === BOSS_MUSIC
    ) {
      this.bossGallops = true;
      this.radio.library.heardFile(BOSS_LAST_MUSIC);
      this.audio.swapSound(
        SoundKey.stageMusic,
        soundOfFile(BOSS_LAST_MUSIC),
        1,
        0.4
      );
    }
  }

  /** A physics step of the race: every kart, then the island's own things round them */
  private raceTick(race: HubRace, now: number) {
    const player = this.player;
    const walls = this.features?.antiGravity() ?? null;
    this.krakenStage?.tick();
    this.carpeStage?.tick();
    this.terrain.overlay = this.krakenStage?.overlay ?? walls?.overlay ?? null;
    this.raceInput = null;
    const online = this.online;
    // (a race together: its start the host's, once given)
    const goAt = this.multi.raceGoAt();
    if (online && race.waiting && goAt !== null) {
      race.go(goAt);
    }
    // (a guest back: its kart where the host's AI left it)
    const resume = online && !online.host ? this.multi.takeResume() : null;
    if (online && resume) {
      online.resume(race, resume, now);
    }
    // (the objects' news since the last step: the host's word, a guest's use)
    if (online) {
      const powers = this.powers;
      for (const [from, message] of this.multi.takeItems()) {
        if (powers instanceof OnlinePowers) {
          powers.receive(from, message, now);
        }
      }
    }
    // (an arena's game, a guest: the host's state, its paint, its end)
    const arena = this.onlineArena;
    if (online && arena && !arena.host) {
      for (const message of this.multi.takeArena()) {
        arena.receive(message, now);
      }
    }
    race.tick(now);
    if (this.raceIntro() && now >= race.introUntil) {
      this.raceIntro.set(false);
    }
    this.raceCalls(race, now);
    // (an arena's game: the Épidémie's Geiger counter)
    if (race instanceof HubBattle && race.game) {
      this.arenaView.tick(race, now, PHYSICS_STEP, this.silent);
    }
    // (the decks' conveyor belts on every kart, on the race's clock; the AIs' lane)
    const city = race instanceof CityRace;
    if (city) {
      this.deep?.flow();
    } else {
      this.lanes?.tick(
        race.racers,
        this.lanesClock(now),
        race.course.racingLine
      );
    }
    this.warn(race, now);
    if (
      this.powers &&
      !this.silent &&
      this.missileAlarm.update(now, player, this.powers.homing())
    ) {
      this.playItem("missileAlarm");
    }
    if (online) {
      this.onlineTick(online, race, now);
    }
    // (the ground asked from here on: the player's, for its wake and the camera)
    this.defineDriverPic(this.raceInput ?? NO_ACTIONS, now);
    if (!city) {
      this.terrain.attend(player.h);
      this.wading(player);
    }
    // The circuit's traps and belts, its volcano's bombs: on every kart (the traps on
    // the race's clock once it is set: where every side of a race together sees them)
    if (!city) {
      this.features?.tick(
        now,
        player,
        race.racers,
        Number.isFinite(race.startTime) ? now - race.startTime : null
      );
    }
    if (this.volcano && race.started(now)) {
      const volcano = this.volcano;
      // (a race together: a guest plays the host's eruptions, the host aims at each
      // player in turn)
      let aim = player;
      if (online && !online.host) {
        for (const message of this.multi.takeEruptions()) {
          volcano.play(eruptionOf(message, race.startTime));
        }
      } else if (online) {
        const humans = race.racers.filter(
          (racer) => racer === player || online.human(racer)
        );
        aim = eruptionAim(humans, player, now - race.startTime);
      }
      volcano.tick(now, race.racers, aim);
    }
    this.raceSlipstream.set(race.draft);
    this.raceSlipstreamBoost.set(race.draftBoostAt);
    if (race instanceof HubBossFight) {
      this.bossMusic(race);
    }
    if (race instanceof HubBossFight && race.over && !this.bossTold) {
      // (a boss fight's outcome: its own screen, boss HUD's)
      this.bossTold = true;
      this.audio.stopSound(SoundKey.drift);
      this.endMusic(race.outcome === "won" ? "won" : "lost");
    }
    if (race.result && this.raceResult() && race.refreshResult()) {
      // (the others' times as they cross the line, on the scores)
      this.raceResult.set(race.result);
    }
    if (race.result && !this.raceResult()) {
      this.scoresAt = performance.now();
      this.scoresCamera.reset();
      this.audio.stopSound(SoundKey.drift);
      // (a battle: knocked out, a defeat; another game: in the lower half)
      const lost =
        race instanceof HubBattle
          ? race.lost
          : !!race.result.battle?.knockedOut;
      // (une course : la victoire est pour le podium)
      const beaten = lost || (!race.rules.battle && race.result.position > 3);
      if (beaten) {
        this.music.rest();
      }
      this.endMusic(raceEnd(race.result.position, race.racers.length, lost));
      if (!race.rules.battle) {
        this.playGame("course-public");
      }
      this.raceResult.set(race.result);
    }
  }

  /**
   * The race's clock at `now` (performance.now): the pause's start while the game is
   * paused (its clocks are moved on by the time waited when it ends)
   */
  private raceClock(now: number): number {
    return this.paused && this.pausedAt >= 0 ? this.pausedAt : now;
  }

  /**
   * The conveyor belts' clock (s, hub-lanes.ts): in a race, from its start (every
   * kart of a race together sees the same lanes; 0 before it); on a ride, the
   * island's clock (its hours gone by, in real seconds)
   */
  private lanesClock(now: number): number {
    const race = this.race;
    if (race) {
      return Number.isFinite(race.startTime)
        ? Math.max(0, this.raceClock(now) - race.startTime) / 1000
        : 0;
    }
    return (this.clock.total() * DAY_LENGTH) / 24 / 1000;
  }

  /** The race's karts, its dome and its magnet drawn; its HUD followed */
  private renderRace(alpha: number, frame: number) {
    // (paused: the countdown, the dome, the magnet and the falls wait with the race)
    const now = this.raceClock(frame);
    if (this.oldDome) {
      this.oldDome.render(now);
      if (this.oldDome.gone(now)) {
        this.oldDome.dispose();
        this.oldDome = null;
      }
    }
    const race = this.race;
    if (!race) {
      return;
    }
    this.dome?.render(now);
    this.magnets?.render(now);
    this.powers?.render(now);
    this.coins?.render(now);
    this.volcano?.render(now);
    this.serpentView?.render(now);
    this.guardianView?.render(now);
    this.standsView?.render(now);
    this.wukongView?.render(now, this.camera?.position ?? null);
    this.bourbeuxView?.render(now);
    this.krakenStage?.render(now, this.player);
    this.carpeStage?.render(now, this.camera?.position ?? null, this.player);
    this.dragonView?.render(now, this.paused ? 0 : this.frameDt);
    if (this.aigleView && race instanceof HubBossFight) {
      const aerie = race.arena.aerie;
      this.aigleView.kartUp = this.player.h - (aerie?.wall.base ?? 0);
      this.aigleView.render(now, this.camera?.position ?? null);
    }
    this.kingView?.render(now, this.camera?.position ?? null);
    this.colosseView?.render(now, this.camera?.position ?? null, this.player);
    this.titanView?.render(now, this.camera?.position ?? null, this.player);
    this.capitaineView?.render(now, this.camera?.position ?? null);
    this.renderNeon(race, now);
    this.harvestView?.render(now, this.camera?.position ?? null);
    const player = this.player;
    // (au fond : aucun mur de l'île, les karts penchés par leur nage)
    const city = race instanceof CityRace ? race : null;
    const walls = city ? null : (this.features?.antiGravity() ?? null);
    const back = this.controls.lookingBack;
    const cameraRotation = Number.isNaN(this.cameraYaw)
      ? player.prevRotation +
        normalizeAngle(player.rotation - player.prevRotation) * alpha +
        (back ? 180 : 0)
      : this.cameraYaw;
    const facing = degToRad(cameraRotation - 180);
    const light = this.kartLight;
    for (const racer of race.racers) {
      const obj = racer.design?.obj;
      if (racer === player || !obj) {
        continue;
      }
      // (a battle: a kart knocked out has left the arena)
      if (racer.outAt >= 0) {
        obj.visible = false;
        continue;
      }
      // (a race together: a kart driven elsewhere, drawn where its states say now)
      if (race.remotes.has(racer)) {
        this.renderRemoteRacer(racer, obj, frame, cameraRotation, facing);
        continue;
      }
      const x = racer.prevX + (racer.x - racer.prevX) * alpha;
      const y = racer.prevY + (racer.y - racer.prevY) * alpha;
      const ground = Number.isNaN(racer.h)
        ? this.terrain.heightAt(x, y)
        : racer.prevH + (racer.h - racer.prevH) * alpha;
      const fall = this.racerService.getFallView(
        racer,
        now,
        RACE_RESPAWN_DELAY
      );
      obj.position.x = x;
      obj.position.y = -y;
      obj.position.z =
        ground +
        racer.zBeforeJump +
        this.racerService.getJumpHeight(racer, now) +
        fall.z;
      obj.visible =
        fall.visible &&
        (this.paused ||
          racer.safeUntil <= now ||
          Math.floor(now / 80) % 2 !== 0);
      if (walls) {
        // (on an anti-gravity wall: laid on it, as the player's)
        walls.rig.placeKart(obj, x, y, ground);
      } else {
        obj.quaternion.identity();
      }
      if (!obj.visible) {
        continue;
      }
      this.updateRaceKart(
        racer,
        racer.prevRotation +
          normalizeAngle(racer.rotation - racer.prevRotation) * alpha,
        spinTurn(racer, now),
        racer.status === RacerStatus.drifting
          ? driftSideOf(racer.driftDirection)
          : 0,
        this.racerService.getDriftingFire(racer, now),
        racer.bonus > 1,
        flipPose(racer, now).angle,
        false,
        city
          ? city.karts.tilt(racer, this.swimTilt)
          : this.landTilt(racer, x, y, ground, racer.rotation)
      );
      const material = racer.design.material;
      material.color.setRGB(
        Math.min(1, Math.max(MIN_KART_LIGHT, light.r * 1.05)),
        Math.min(1, Math.max(MIN_KART_LIGHT, light.g * 1.05)),
        Math.min(1, Math.max(MIN_KART_LIGHT, light.b * 1.05))
      );
      if (racer.tint !== null) {
        material.color.multiply(this.tintColor.setHex(racer.tint));
      }
      // Its view by its angle to the camera (side, front...)
      const rotation =
        racer.prevRotation +
        normalizeAngle(racer.rotation - racer.prevRotation) * alpha;
      // (up the gorge's wall, seen from off it: laid against the wall, nose up the
      // lane, its back view; hub-antigravity.ts seenOnWall)
      if (
        this.camera &&
        walls?.seenOnWall(
          racer.design.plane,
          obj,
          this.camera,
          x,
          y,
          ground,
          rotation
        )
      ) {
        this.racerService.updateRacerPic(
          racer,
          viewPic(0, racer.driver.turntable)
        );
        continue;
      }
      racer.design.plane.rotation.set(
        Math.PI / 2,
        facing,
        flipPose(racer, now).angle
      );
      const spin = spinTurn(racer, now);
      const relative = normalizeAngle(rotation - cameraRotation + spin);
      // (drifting, seen from behind: its drift's smoke then sparks, as on the maps)
      this.racerService.updateRacerPic(
        racer,
        opponentDriftPic(
          racer,
          relative,
          now,
          this.racerService.getDriftingFire(racer, now),
          this.ticks
        ) ?? viewPic(relative, racer.driver.turntable)
      );
    }
    if (this.hearts && this.camera) {
      this.hearts.render(now, this.camera);
    }
    if (race instanceof HubBattle && !race.game) {
      // (the player's hearts over its kart: in play; knocked out, its burst a moment)
      const out = race.player.outAt;
      this.placeHeartsArc(
        this.battleHeartsSlot,
        Math.max(race.rules.battle?.hearts ?? 3, race.player.hearts),
        battleHeartsShown(
          race.over,
          out >= 0 ? now - race.startTime - out : -1,
          !!this.raceResult()
        )
      );
    }
    // (another arena game: its objects, its marks over the karts; none under the
    // scores)
    if (
      race instanceof HubBattle &&
      race.game &&
      this.camera &&
      this.renderer
    ) {
      const terrain = this.terrain;
      const level = player.h;
      this.arenaView.render(
        race,
        now,
        this.camera,
        this.renderer.domElement.getBoundingClientRect(),
        (x, y) => terrain.at(level, () => terrain.heightAt(x, y)),
        !this.raceResult()
      );
    }
    if (race instanceof HubBossFight) {
      this.aimBossTarget(race, now);
    } else if (this.pilotTags && this.camera && this.renderer) {
      // (the karts placed: their pilots' tags over them; none under the scores)
      if (this.raceResult()) {
        this.pilotTags.clear();
      } else {
        this.pilotTags.update(
          this.camera,
          this.renderer.domElement.getBoundingClientRect(),
          race.racers,
          player,
          this.settings.value.pilotLabels,
          this.tagHost,
          race instanceof HubBattle && this.heartsArc.shown
            ? this.heartsArc.box
            : null
        );
      }
    }
    this.renderWaves(race, now);
    const hud = race.hud(now);
    if (hud !== this.raceHud()) {
      this.raceHud.set(hud);
    }
  }

  private readonly tintColor = new Color();
  private readonly swimTilt: Tilt = { pitch: 0, roll: 0 };

  /**
   * A race's other kart in 3D, this frame: `rotation` its heading (deg), `spin` a
   * spin's turn (deg), `drift` its side (-1 left, 1 right, 0 none) and fire, `flip`
   * a heavy hit's somersault (rad)
   */
  private updateRaceKart(
    racer: Racer,
    rotation: number,
    spin: number,
    drift: number,
    fire: DriftFire,
    boost: boolean,
    flip = 0,
    sail = false,
    tilt: Tilt | null = null
  ) {
    const kart = this.raceKarts.get(racer);
    if (!kart) {
      return;
    }
    // (drifting: turned into the turn as the player's is, a lean as the sprite's)
    const turn = spin || (drift ? -drift * DRIFT_TURN : 0);
    // (far from the camera: a few px, its effects left out, its pilot posed less)
    const camera = this.camera;
    const far =
      !!camera &&
      Math.hypot(racer.x - camera.position.x, -racer.y - camera.position.y) >
        KART_FAR;
    let shown = this.raceTilts.get(racer);
    if (!shown) {
      shown = { pitch: 0, roll: 0 };
      this.raceTilts.set(racer, shown);
    }
    easeTilt(shown, tilt, this.frameDt * 1000);
    kart.update(racer, this.frameDt, degToRad(rotation - 90), 0, turn, -drift, {
      ...(this.waveView ? { float: 1 } : {}),
      size: racer.size ?? 1,
      top: this.deep?.active ? undefined : this.underWheels(racer.x, racer.y),
      sail: sail ? 1 : 0,
      boost,
      drift,
      fire,
      fx: this.driftFx ?? undefined,
      far,
      flip,
      pitch: shown.pitch,
      roll: shown.roll,
    });
  }

  /** Another player's kart, on the ground here: its slope (null: level) */
  private remoteTilt(
    x: number,
    y: number,
    z: number,
    rotation: number,
    flags: number
  ): Tilt | null {
    const terrain = this.terrain;
    if (
      !terrain ||
      (flags & (KART_FLAGS.glide | KART_FLAGS.fly | KART_FLAGS.climb)) !== 0 ||
      deepSeenFromIsland(x, y) ||
      terrain.isSea(x, y) ||
      this.features?.antiGravity()?.onWall(x, y, z) ||
      // (in the air: a jump)
      Math.abs(terrain.heightToward(x, y, z, x, y) - z) > REMOTE_ON_GROUND
    ) {
      return null;
    }
    return groundTilt(terrain, x, y, z, rotation);
  }

  /**
   * A race together's kart driven elsewhere (another player's, the host's AI on a
   * guest's side): where its states put it now, its view by its angle to the
   * camera's (its spin, its drift as they tell)
   */
  private renderRemoteRacer(
    racer: Racer,
    obj: Object3D,
    now: number,
    cameraRotation: number,
    facing: number
  ) {
    const at = this.online?.sample(racer, now) ?? null;
    obj.visible = !!at && (at.flags & KART_FLAGS.hidden) === 0;
    if (!at || !obj.visible || !racer.design) {
      return;
    }
    obj.position.set(at.x, -at.y, at.z + racer.zBeforeJump);
    obj.quaternion.identity();
    const light = this.kartLight;
    racer.design.material.color.setRGB(
      Math.min(1, Math.max(MIN_KART_LIGHT, light.r * 1.05)),
      Math.min(1, Math.max(MIN_KART_LIGHT, light.g * 1.05)),
      Math.min(1, Math.max(MIN_KART_LIGHT, light.b * 1.05))
    );
    // (a heavy hit: its turn is its somersault's)
    const flip = (at.flags & KART_FLAGS.flip) === 0 ? 0 : degToRad(at.turn);
    racer.design.plane.rotation.set(Math.PI / 2, facing, flip);
    const drift = at.flags & (KART_FLAGS.driftLeft | KART_FLAGS.driftRight);
    racer.status = drift ? RacerStatus.drifting : RacerStatus.normal;
    if (at.flags & KART_FLAGS.driftLeft) {
      racer.driftDirection = RotateDirection.left;
    } else if (at.flags & KART_FLAGS.driftRight) {
      racer.driftDirection = RotateDirection.right;
    } else {
      racer.driftDirection = RotateDirection.front;
    }
    const relative = normalizeAngle(
      at.rotation + (flip ? 0 : at.turn) - cameraRotation
    );
    this.racerService.updateRacerPic(
      racer,
      opponentDriftPic(racer, relative, now, DriftFire.none, this.ticks) ??
        viewPic(relative, racer.driver.turntable)
    );
    racer.speed = at.speed;
    this.updateRaceKart(
      racer,
      at.rotation,
      !flip && Math.abs(at.turn) > 60 ? at.turn : 0,
      racer.status === RacerStatus.drifting
        ? driftSideOf(racer.driftDirection)
        : 0,
      DriftFire.none,
      (at.flags & KART_FLAGS.boost) !== 0,
      flip,
      (at.flags & KART_FLAGS.glide) !== 0,
      this.remoteTilt(at.x, at.y, at.z, at.rotation, at.flags)
    );
  }

  private kartSound() {
    const player = this.player;
    if (player.status === RacerStatus.drifting) {
      this.audio.playSound(SoundKey.drift);
    } else {
      this.audio.stopSound(SoundKey.drift);
    }
    // (the nearest karts heard too: the race's, the other players')
    const others = [
      ...(this.race?.racers ?? []),
      ...(this.remotes?.kartRacers() ?? []),
    ];
    const now = performance.now();
    this.audio.updateEngine(player, now, others);
    this.kartNoises(player);
    this.audio.updateLoops(
      new Map([
        ...itemLoopsHeard(this.powers?.soundLoops(now) ?? [], player),
        ...this.kartSounds.loops(),
        ...stormLoop(this.colosseView?.storming ?? 0),
        ...harvestLoop(this.bossFight()?.foe, player),
      ])
    );
  }

  /** Les bruits du kart à cette image : ses chocs, ses sauts, le sol sous ses roues */
  private kartNoises(player: Racer) {
    const still = (this.paused && !this.online) || player.fallStart >= 0;
    const top = this.drivers.getCarMaxSpeed(player) / player.difficulty;
    const shots = this.kartSounds.update(
      {
        speed: still ? 0 : player.speed / (top || 1),
        ground: this.shoreCarry ? null : this.groundOf(player),
        airborne: player.airborne,
        airTicks: player.airTicks,
        trick: player.trick || player.figure > 0,
        jumpStart: player.jumpStart,
        wallHits: player.wallHits,
        scrapes: player.scrapes,
        miniTurbos: player.miniTurbos,
        hearts:
          this.race instanceof HubBossFight
            ? this.race.playerHp
            : player.hearts,
        floating: player.floats && floatsOn(player, this.wade),
      },
      this.frameDt
    );
    for (const shot of shots) {
      // (en gravité faible, il se pose autrement : lightTick)
      if (shot.id === "kart-atterrit" && this.meteorite.gravity.on) {
        continue;
      }
      this.playGame(shot.id, shot.volume, shot.rate);
    }
  }

  /** Ce que les roues du kart touchent (ground-sounds.ts), null : rien à entendre */
  private groundOf(player: Racer): Ground | null {
    const { terrain, island } = this;
    if (!terrain || !island || player.airborne) {
      return null;
    }
    if (this.kartClimb.on) {
      return "griffes";
    }
    const { x, y, h } = player;
    terrain.attend(h);
    const floor = terrain.platforms?.floor(x, y, h) ?? null;
    const cave = terrain.sheltered(x, y);
    const attr = island.inside(x, y) ? island.attrAt(x, y) : 0;
    const bridge = (attr & ATTR_BRIDGE) !== 0;
    const road = (attr & ATTR_ROAD) !== 0;
    return groundUnder({
      biome: island.inside(x, y) ? island.biomeAt(x, y).id : null,
      wet: terrain.waterDepth(x, y) > 0,
      ice: terrain.icyAt(x, y),
      cave,
      deck: floor ? terrain.platforms.deckStyle(floor.platform) : null,
      platform: floor !== null,
      bridge,
      stone:
        bridge &&
        propsAround(island, STONE_BRIDGE, x, y, STONE_NEAR).length > 0,
      road,
      look: road ? (this.roadLooks?.at(x, y) ?? null) : null,
    });
  }

  /** Les annonces d'une course : son départ (le GO à 3 s), son dernier tour */
  private raceCalls(race: HubRace, now: number) {
    if (this.raceTold?.race !== race) {
      this.raceTold = { race, start: false, last: null, fast: false };
    }
    const told = this.raceTold;
    const left = race.startTime - now;
    if (!told.start && left <= COUNTDOWN_DURATION) {
      told.start = true;
      // (rejointe en route : trop tard)
      if (left > COUNTDOWN_DURATION - 300) {
        this.playGame("course-depart");
      }
    }
    if (
      told.last === null &&
      race.laps > 1 &&
      !race.rules.battle &&
      race.player.turn === race.laps - 1
    ) {
      told.last = now - race.startTime;
      this.audio.duckSound(SoundKey.stageMusic, LAST_LAP_DUCK);
      this.playGame("course-dernier-tour");
    }
    // (sur l'horloge de la course : une pause l'arrête aussi ; déjà fini : trop tard)
    if (
      told.last !== null &&
      !told.fast &&
      !race.result &&
      now - race.startTime - told.last >= LAST_LAP_SIGNAL
    ) {
      told.fast = true;
      this.audio.setTempo(SoundKey.stageMusic, lastLapTempo(race.course.id));
    }
  }

  private lendAll() {
    this.debugShrink = true;
    this.debugClimb = true;
    this.debugGlider = true;
    this.debugDive = true;
    this.studs.debug = true;
  }

  /**
   * `hubDebug.lieu("arbre", "village")` : devant un lieu qui demande des capacités, toutes
   * prêtées. Les autres lieux : la commande installée avant celle-ci
   */
  private readonly installWilds = addHubDebug(
    "lieu",
    wildPlaces(
      {
        arbre: HubOldTree.spots(),
        sanctuaire: HubSanctuary.spots(),
        foire: HubFair.spots(),
        riviera: HubRiviera.spots(),
        gala: HubGala.spots(),
        forges: HubForges.spots(),
        toriis: HubToriis.spots(),
        relais: HubRelay.spots(),
        barrage: DAM_SPOTS,
        musee: HubTreasures.spots(),
        kermesse: Kermesse.spots(),
      },
      async ({ x, y, h, way }) => {
        this.lendAll();
        this.debugSeals = true;
        return (await this.placeApart(x, y, h, way)) !== null;
      }
    )
  );
}

/** Ce qu'on entend au sanctuaire des Quatre Sceaux (des sons déjà dans le jeu) */
const SANCTUARY_SOUNDS = {
  door: "lieu-porte",
  seal: "kart-anneau",
  splash: "kart-plouf",
  rune: "lieu-teleporteur",
  start: "course-porte",
  end: "course-victoire",
} as const satisfies Record<SanctuarySound, string>;

/** Une course finie si loin de son départ (px) : la fin d'une coupe, une autre région */
const FAR_BACK = 3000;

/** The least of some levels in Lava Works' bowl (none: 0) */
function least(levels: readonly BowlLevel[]): BowlLevel {
  return levels.length === 0 ? 0 : (Math.min(...levels) as BowlLevel);
}
