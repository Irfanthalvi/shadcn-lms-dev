
export const BOARD_TYPES = {
  SINDH: "sindh",
  PUNJAB: "punjab",
  FEDERAL: "federal",
  OTHER: "other",
};

export const BOARDS = [
  // Sindh
  {
    id: "bsek",
    name: "Board of Secondary Education Karachi",
    shortName: "BSEK",
    category: BOARD_TYPES.SINDH,
    province: "Sindh",
    levels: ["secondary"],
    classes: [9, 10],
    active: true,
  },
  {
    id: "biek",
    name: "Board of Intermediate Education Karachi",
    shortName: "BIEK",
    category: BOARD_TYPES.SINDH,
    province: "Sindh",
    levels: ["intermediate"],
    classes: [11, 12],
    active: true,
  },
  {
    id: "bise-hyderabad",
    name: "BISE Hyderabad",
    shortName: "BISE Hyderabad",
    category: BOARD_TYPES.SINDH,
    province: "Sindh",
    levels: ["secondary", "intermediate"],
    classes: [9, 10, 11, 12],
    active: true,
  },
  {
    id: "bise-sukkur",
    name: "BISE Sukkur",
    shortName: "BISE Sukkur",
    category: BOARD_TYPES.SINDH,
    province: "Sindh",
    levels: ["secondary", "intermediate"],
    classes: [9, 10, 11, 12],
    active: true,
  },
  {
    id: "bise-larkana",
    name: "BISE Larkana",
    shortName: "BISE Larkana",
    category: BOARD_TYPES.SINDH,
    province: "Sindh",
    levels: ["secondary", "intermediate"],
    classes: [9, 10, 11, 12],
    active: true,
  },
  {
    id: "bise-mirpurkhas",
    name: "BISE Mirpurkhas",
    shortName: "BISE Mirpurkhas",
    category: BOARD_TYPES.SINDH,
    province: "Sindh",
    levels: ["secondary", "intermediate"],
    classes: [9, 10, 11, 12],
    active: true,
  },

  // Punjab
  ...[
    ["bise-lahore", "BISE Lahore"],
    ["bise-rawalpindi", "BISE Rawalpindi"],
    ["bise-faisalabad", "BISE Faisalabad"],
    ["bise-multan", "BISE Multan"],
    ["bise-gujranwala", "BISE Gujranwala"],
    ["bise-sargodha", "BISE Sargodha"],
    ["bise-bahawalpur", "BISE Bahawalpur"],
    ["bise-dg-khan", "BISE Dera Ghazi Khan"],
    ["bise-sahiwal", "BISE Sahiwal"],
  ].map(([id, name]) => ({
    id,
    name,
    shortName: name,
    category: BOARD_TYPES.PUNJAB,
    province: "Punjab",
    levels: ["secondary", "intermediate"],
    classes: [9, 10, 11, 12],
    active: true,
  })),

  // Federal
  {
    id: "fbise",
    name: "Federal Board of Intermediate and Secondary Education",
    shortName: "FBISE",
    category: BOARD_TYPES.FEDERAL,
    province: "Federal",
    levels: ["secondary", "intermediate"],
    classes: [9, 10, 11, 12],
    active: true,
  },

  // Other boards — activate after verifying their official details
  {
    id: "ajk-bise",
    name: "AJK Board",
    shortName: "AJK BISE",
    category: BOARD_TYPES.OTHER,
    province: "AJK",
    levels: ["secondary", "intermediate"],
    classes: [9, 10, 11, 12],
    active: false,
  },
  {
    id: "bise-peshawar",
    name: "BISE Peshawar",
    shortName: "BISE Peshawar",
    category: BOARD_TYPES.OTHER,
    province: "Khyber Pakhtunkhwa",
    levels: ["secondary", "intermediate"],
    classes: [9, 10, 11, 12],
    active: false,
  },
  {
    id: "bbise-quetta",
    name: "Balochistan Board",
    shortName: "BBISE Quetta",
    category: BOARD_TYPES.OTHER,
    province: "Balochistan",
    levels: ["secondary", "intermediate"],
    classes: [9, 10, 11, 12],
    active: false,
  },
];

export const STUDY_MEDIUMS = [
  { id: "english", name: "English" },
  { id: "urdu", name: "Urdu" },
  { id: "sindhi", name: "Sindhi" },
];

export const CLASS_OPTIONS = [8, 9, 10, 11, 12].map((grade) => ({
  id: `class-${grade}`,
  grade,
  name: `Class ${grade}`,
  level: grade <= 10 ? "secondary" : "intermediate",
}));

export const getBoardsByCategory = (category) =>
  BOARDS.filter((board) => board.category === category && board.active);

export const getBoardById = (boardId) =>
  BOARDS.find((board) => board.id === boardId) || null;

export const getClassesByBoard = (boardId) => {
  const board = getBoardById(boardId);
  if (!board) return [];

  return CLASS_OPTIONS.filter((item) =>
    board.classes.includes(item.grade)
  );
};
