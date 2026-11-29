// Chapter ledger: ONE entry per scroll beat, in order. Single source of truth for camera and story timing.
//   id       matches a DOM section [data-ch="id"] (or `section` when several beats share one section)
//   at       anchor position inside a shared section (0..1, default 0.5)
//   cam      desktop camera endpoint { p: position, t: target, fov }; m = mobile override (merged over cam)
//   via      waypoint the camera passes on its way INTO this chapter (doors, openings: never cross a wall)
//   dwell    share of the outgoing segment during which the camera holds this endpoint (reading / story time)
//   menu     false hides the beat from the chapter menu (e.g. sub-beats of a shared section)
export const CHAPTERS = [
  { id: 'intro',   cam: { p: [14, 3.2, 16], t: [0, 2.2, 0], fov: 46 }, m: { p: [16, 3.6, 22], fov: 62 } },
  { id: 'approach', cam: { p: [7, 2.0, 7.5], t: [0, 1.6, -0.5], fov: 44 }, m: { p: [8, 2.4, 10], fov: 60 }, dwell: 0.2 },
  { id: 'detail-a', section: 'details', at: 0.2, cam: { p: [4.4, 1.75, 3.6], t: [2.6, 1.3, 1.4], fov: 40 }, m: { fov: 56 }, dwell: 0.45, menu: false },
  { id: 'detail-b', section: 'details', at: 0.55, cam: { p: [-0.4, 1.75, 3.5], t: [-2.2, 1.3, 1.2], fov: 40 }, m: { fov: 56 }, dwell: 0.45, menu: false },
  { id: 'detail-c', section: 'details', at: 0.88, cam: { p: [2.4, 1.8, 1.9], t: [0.4, 1.25, -0.6], fov: 42 }, m: { fov: 60 }, dwell: 0.45, menu: false },
  { id: 'night',   cam: { p: [10, 2.6, 9], t: [0, 2, 0], fov: 46 }, m: { p: [12, 3, 13], fov: 62 }, dwell: 0.4 },
  { id: 'end',     cam: { p: [18, 9, 20], t: [0, 1.5, 0], fov: 42 }, m: { p: [22, 12, 28], fov: 58 } },
];

// Effect windows in chapter units (progress p = 0 … CHAPTERS.length - 1). Keep EVERY threshold here.
export const FX = {
  day:      [[0, 3, 0.35, 0.55], [3, 4.6, 0.55, 0.85], [4.6, 5.2, 0.85, 1.0]],   // afternoon → dusk (0..1 sun path)
  night:    [4.7, 5.3],
  assemble: [0.4, 1.4],              // the hero object builds itself while the camera approaches
  story:    [2, 3, 4],               // the story object visits these beats (indices into CHAPTERS)
};
