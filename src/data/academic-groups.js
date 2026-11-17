
export const ACADEMIC_GROUPS = [
  {
    id: "general",
    name: "General",
    grades: [8],
    active: true,
  },
  {
    id: "science",
    name: "Science",
    grades: [8, 9, 10],
    active: true,
  },
  {
    id: "humanities",
    name: "Humanities / Arts",
    grades: [9, 10, 11, 12],
    active: true,
  },
  {
    id: "pre-medical",
    name: "Pre-Medical",
    grades: [11, 12],
    active: true,
  },
  {
    id: "pre-engineering",
    name: "Pre-Engineering",
    grades: [11, 12],
    active: true,
  },
  {
    id: "computer-science",
    name: "Computer Science / IT",
    grades: [9, 10, 11, 12],
    active: true,
  },
  {
    id: "commerce",
    name: "Commerce",
    grades: [9, 10, 11, 12],
    active: true,
  },
];

export const getGroupsByClass = (grade) =>
  ACADEMIC_GROUPS.filter(
    (group) => group.active && group.grades.includes(Number(grade))
  );

export const getGroupById = (groupId) =>
  ACADEMIC_GROUPS.find((group) => group.id === groupId) || null;
