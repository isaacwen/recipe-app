// Line icons drawn on a 24 by 24 grid.
const P = {
 "book": "<path d=\"M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5z\"/><path d=\"M4 20.5A2.5 2.5 0 0 0 6.5 21H20v-3\"/>",
 "cart": "<path d=\"M3 4h2.5l2.2 11h10.6L21 7.5H6.3\"/><circle cx=\"9\" cy=\"19.5\" r=\"1.4\"/><circle cx=\"17\" cy=\"19.5\" r=\"1.4\"/>",
 "jar": "<path d=\"M7 3h10v3H7z\"/><path d=\"M7.5 6C6 7.5 5.5 8.5 5.5 10.500V19a2 2 0 0 0 2 2h9a2 2 0 0 0 2-2v-8.500C18.500 8.500 18 7.500 16.500 6\"/><path d=\"M5.500 12.500h13\"/>",
 "plus": "<path d=\"M12 5v14M5 12h14\"/>",
 "minus": "<path d=\"M5 12h14\"/>",
 "x": "<path d=\"M6 6l12 12M18 6L6 18\"/>",
 "gear": "<circle cx=\"12\" cy=\"12\" r=\"3.2\"/><path d=\"M12 3v2.500M12 18.500V21M3 12h2.500M18.500 12H21M5.600 5.600l1.800 1.800M16.600 16.600l1.800 1.800M18.400 5.600l-1.800 1.800M7.400 16.600l-1.800 1.800\"/>",
 "search": "<circle cx=\"11\" cy=\"11\" r=\"6.500\"/><path d=\"M16 16l4.500 4.500\"/>",
 "right": "<path d=\"M9 5l7 7-7 7\"/>",
 "left": "<path d=\"M15 5l-7 7 7 7\"/>",
 "down": "<path d=\"M5 9l7 7 7-7\"/>",
 "more": "<circle cx=\"5\" cy=\"12\" r=\"1.300\"/><circle cx=\"12\" cy=\"12\" r=\"1.300\"/><circle cx=\"19\" cy=\"12\" r=\"1.300\"/>",
 "check": "<path d=\"M5 12.500l4.500 4.500L19 7.500\"/>",
 "link": "<path d=\"M10 14a4 4 0 0 0 5.700 0l3-3A4 4 0 0 0 13 5.300l-1 1\"/><path d=\"M14 10a4 4 0 0 0-5.700 0l-3 3A4 4 0 0 0 11 18.700l1-1\"/>",
 "alert": "<path d=\"M12 4L2.500 20h19z\"/><path d=\"M12 10v4.500M12 17.300v.1\"/>",
 "clock": "<circle cx=\"12\" cy=\"12\" r=\"8.500\"/><path d=\"M12 7v5.300l3.500 2\"/>",
 "trash": "<path d=\"M4.500 7h15M9.500 7V4h5v3M6.500 7l1 13.500h9l1-13.500\"/>",
 "edit": "<path d=\"M4 20l1-4.500L16.500 4 20 7.500 8.500 19z\"/>",
 "off": "<path d=\"M3 3l18 18M8.500 13a5 5 0 0 1 3-1.400M5 9.700a11 11 0 0 1 4-2.300M13 7a11 11 0 0 1 6 2.700M12 18v.1\"/>",
 "out": "<path d=\"M13 4h7v7M20 4l-9 9M17 14v6H4V7h6\"/>",
 "retry": "<path d=\"M19.500 12a7.500 7.500 0 1 1-2.300-5.400M19.500 3.500v4.200h-4.200\"/>",
 "note": "<path d=\"M6 3h9l4 4v14H6zM9 11h7M9 15h7\"/>",
 "key": "<circle cx=\"8\" cy=\"15\" r=\"4\"/><path d=\"M11 12l8.500-8.500M16 7l3 3\"/>",
 "grip": "<path d=\"M5 9h14M5 15h14\"/>",
 "bowl": "<path d=\"M3 11h18a9 9 0 0 1-6 8.500V21H9v-1.500A9 9 0 0 1 3 11z\"/><path d=\"M8.500 7.500c0-1.500 1.500-1.500 1.500-3M14 7.500c0-1.500 1.500-1.500 1.500-3\"/>"
};
export const icon = (name, size = 22, width = 2) => `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round">${P[name]}</svg>`;
