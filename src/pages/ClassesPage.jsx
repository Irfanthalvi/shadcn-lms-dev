
import React, { useState, useMemo, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useLms } from "@/context/LmsContext";
import { useAuth } from "@/context/AuthContext";
import { BOARDS, BOARD_TYPES } from "@/data/board-config";
import {
  GraduationCap,
  BookOpen,
  ArrowRight,
  Plus,
  Pencil,
  Trash2,
  Layers,
  Search,
  CheckCircle2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";

const ACTIVE_BOARDS = BOARDS.filter((board) => board.active);

const BOARD_CATEGORIES = [
  { id: BOARD_TYPES.SINDH, label: "Sindh Boards" },
  { id: BOARD_TYPES.PUNJAB, label: "Punjab Boards" },
  { id: BOARD_TYPES.FEDERAL, label: "Federal Board" },
  { id: BOARD_TYPES.OTHER, label: "Other Boards" },
];

const INITIAL_FORM = {
  name: "",
  grade: "",
  description: "",
  boardId: "",
};

export default function ClassesPage() {
  const navigate = useNavigate();

  const {
    classes,
    subjects,
    chapters,
    addClass,
    updateClass,
    deleteClass,
    loadingLms,
  } = useLms();

  const { isAdmin } = useAuth();

  const [search, setSearch] = useState("");
  const [selectedBoard, setSelectedBoard] = useState("all");
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingClass, setEditingClass] = useState(null);
  const [formData, setFormData] = useState(INITIAL_FORM);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!isAdmin) {
      navigate("/dashboard", { replace: true });
    }
  }, [isAdmin, navigate]);

  const boardMap = useMemo(
    () => new Map(ACTIVE_BOARDS.map((board) => [board.id, board])),
    []
  );

  const filteredClasses = useMemo(() => {
    const query = search.trim().toLowerCase();

    return [...classes]
      .filter((cls) => {
        const matchesBoard =
          selectedBoard === "all"
            ? true
            : selectedBoard === "unassigned"
              ? !cls.boardId
              : String(cls.boardId) === selectedBoard;

        const matchesSearch =
          !query ||
          (cls.name || "").toLowerCase().includes(query) ||
          String(cls.grade || "").includes(query) ||
          (cls.description || "").toLowerCase().includes(query);

        return matchesBoard && matchesSearch;
      })
      .sort((a, b) => Number(a.grade || 0) - Number(b.grade || 0));
  }, [classes, search, selectedBoard]);

  const openAddModal = () => {
    setEditingClass(null);
    setFormData({ ...INITIAL_FORM });
    setIsModalOpen(true);
  };

  const openEditModal = (cls, event) => {
    event.stopPropagation();

    setEditingClass(cls);
    setFormData({
      name: cls.name || "",
      grade: cls.grade?.toString() || "",
      description: cls.description || "",
      boardId: cls.boardId || "",
    });

    setIsModalOpen(true);
  };

  const handleDelete = async (classId, className, event) => {
    event.stopPropagation();

    const confirmed = window.confirm(
      `Are you sure you want to delete ${className}? This will remove all its subjects and quizzes.`
    );

    if (confirmed) {
      try {
        await deleteClass(classId);
      } catch (error) {
        console.error("Failed to delete class:", error);
      }
    }
  };

  const handleSubmit = async (event) => {
    event.preventDefault();

    if (
      !formData.name.trim() ||
      !formData.grade ||
      !formData.boardId
    ) {
      return;
    }

    const grade = Number(formData.grade);

    if (!Number.isInteger(grade) || grade < 8 || grade > 12) {
      window.alert("Please select a valid grade between 8 and 12.");
      return;
    }

    if (!boardMap.has(formData.boardId)) {
      window.alert("Please select a valid active examination board.");
      return;
    }

    const payload = {
      name: formData.name.trim(),
      grade,
      description: formData.description.trim(),
      boardId: formData.boardId,
    };

    setIsSubmitting(true);

    try {
      if (editingClass) {
        await updateClass(editingClass.id, payload);
      } else {
        await addClass(payload);
      }

      setIsModalOpen(false);
      setEditingClass(null);
      setFormData({ ...INITIAL_FORM });
    } catch (error) {
      console.error("Failed to save class:", error);
      window.alert(error?.message || "Unable to save class.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const getBoardName = (boardId) =>
    boardMap.get(boardId)?.shortName || "Board not assigned";

  const selectedBoardInfo = boardMap.get(selectedBoard);

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-8 animate-in fade-in duration-300">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border/80 pb-6">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-xs px-3 py-1 rounded-full font-bold bg-primary/10 text-primary border border-primary/20 flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              Admin Board & Curriculum Setup
            </span>
          </div>

          <h1 className="text-2xl sm:text-3xl lg:text-4xl font-black tracking-tight text-foreground mt-2">
            Academic Classes
          </h1>

          <p className="text-xs sm:text-sm text-muted-foreground mt-1 max-w-2xl leading-relaxed">
            Manage classes under their respective examination boards.
            Existing class records and IDs are preserved.
          </p>
        </div>

        <Button
          onClick={openAddModal}
          className="gap-2 shrink-0 shadow-sm rounded-xl font-bold text-xs h-10 px-4"
        >
          <Plus className="w-4 h-4" />
          Add New Class
        </Button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="space-y-2">
          <Label htmlFor="boardFilter">Filter by Examination Board</Label>

          <select
            id="boardFilter"
            value={selectedBoard}
            onChange={(event) => setSelectedBoard(event.target.value)}
            className="w-full h-10 rounded-xl border border-input bg-background px-3 text-sm"
          >
            <option value="all">All Boards</option>
            <option value="unassigned">Unassigned Classes</option>

            {BOARD_CATEGORIES.map((category) => {
              const categoryBoards = ACTIVE_BOARDS.filter(
                (board) => board.category === category.id
              );

              if (!categoryBoards.length) return null;

              return (
                <optgroup key={category.id} label={category.label}>
                  {categoryBoards.map((board) => (
                    <option key={board.id} value={board.id}>
                      {board.name}
                    </option>
                  ))}
                </optgroup>
              );
            })}
          </select>
        </div>

        <div className="space-y-2">
          <Label htmlFor="classSearch">Search Classes</Label>

          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />

            <Input
              id="classSearch"
              placeholder="Search by grade, title or description..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              className="pl-9 h-10 text-xs rounded-xl"
            />
          </div>
        </div>
      </div>

      {selectedBoardInfo && (
        <div className="rounded-xl border border-primary/20 bg-primary/5 p-4">
          <p className="text-sm font-bold">{selectedBoardInfo.name}</p>
          <p className="text-xs text-muted-foreground mt-1">
            {selectedBoardInfo.province} · {selectedBoardInfo.classes.map((grade) => `Class ${grade}`).join(", ")}
          </p>
        </div>
      )}

      <div className="flex justify-between text-xs text-muted-foreground font-semibold">
        <span>
          Showing {filteredClasses.length} of {classes.length} Classes
        </span>
        <span>{ACTIVE_BOARDS.length} Active Boards</span>
      </div>

      {loadingLms ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3].map((item) => (
            <div
              key={item}
              className="h-52 rounded-3xl bg-card border border-border animate-pulse p-6 space-y-4"
            >
              <div className="w-20 h-5 bg-muted rounded-full" />
              <div className="w-36 h-6 bg-muted rounded-lg" />
              <div className="w-full h-10 bg-muted rounded-lg" />
            </div>
          ))}
        </div>
      ) : filteredClasses.length === 0 ? (
        <div className="text-center py-16 bg-card border border-dashed border-border rounded-3xl p-8 space-y-4">
          <GraduationCap className="w-12 h-12 text-muted-foreground/60 mx-auto" />

          <div>
            <h3 className="text-base font-bold text-foreground">
              No classes found
            </h3>
            <p className="text-xs text-muted-foreground">
              {search || selectedBoard !== "all"
                ? "No classes match your selected filters."
                : "No classes have been added yet."}
            </p>
          </div>

          <Button onClick={openAddModal} className="gap-2 text-xs rounded-xl">
            <Plus className="w-4 h-4" />
            Add First Class
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredClasses.map((cls) => {
            const classSubjectCount = subjects.filter(
              (subject) => String(subject.classId) === String(cls.id)
            ).length;

            const classChapterCount = (chapters || []).filter(
              (chapter) => String(chapter.classId) === String(cls.id)
            ).length;

            return (
              <div
                key={cls.id}
                onClick={() => navigate(`/classes/${cls.id}/subjects`)}
                className="group relative bg-card text-card-foreground border border-border/80 rounded-3xl p-6 sm:p-7 transition-all duration-300 cursor-pointer flex flex-col justify-between hover:shadow-xl hover:-translate-y-1 hover:border-primary/40"
              >
                <div>
                  <div className="flex items-center justify-between mb-4 gap-2">
                    <span className="text-xs font-bold uppercase tracking-wider px-3 py-1 rounded-full bg-primary/10 text-primary border border-primary/20">
                      Grade {cls.grade || cls.name}
                    </span>

                    <div className="flex items-center gap-1">
                      <span className="text-[10px] font-semibold px-2.5 py-1 rounded-full bg-muted text-muted-foreground">
                        {getBoardName(cls.boardId)}
                      </span>

                      <div
                        className="flex items-center"
                        onClick={(event) => event.stopPropagation()}
                      >
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-muted-foreground hover:text-foreground rounded-lg"
                          onClick={(event) => openEditModal(cls, event)}
                          title="Edit Class"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </Button>

                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-muted-foreground hover:text-destructive hover:bg-destructive/10 rounded-lg"
                          onClick={(event) =>
                            handleDelete(cls.id, cls.name, event)
                          }
                          title="Delete Class"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </Button>
                      </div>
                    </div>
                  </div>

                  <h2 className="text-2xl font-black text-foreground group-hover:text-primary transition-colors">
                    {cls.name}
                  </h2>

                  <p className="text-xs text-muted-foreground mt-2 line-clamp-2 leading-relaxed">
                    {cls.description || "Academic class and curriculum setup."}
                  </p>
                </div>

                <div className="mt-7 pt-5 border-t border-border/60 flex items-center justify-between">
                  <div className="flex items-center gap-3 text-xs text-muted-foreground font-semibold">
                    <span className="flex items-center gap-1">
                      <BookOpen className="w-3.5 h-3.5 text-primary" />
                      {classSubjectCount} Subjects
                    </span>

                    <span>•</span>

                    <span className="flex items-center gap-1">
                      <Layers className="w-3.5 h-3.5 text-primary" />
                      {classChapterCount} Chapters
                    </span>
                  </div>

                  <span className="inline-flex items-center gap-1 text-xs font-bold text-primary group-hover:translate-x-1 transition-transform">
                    View Subjects
                    <ArrowRight className="w-3.5 h-3.5" />
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
        <DialogContent className="sm:max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle>
              {editingClass ? "Edit Class" : "Add New Class"}
            </DialogTitle>
          </DialogHeader>

          <form onSubmit={handleSubmit} className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label htmlFor="classBoard">Examination Board *</Label>

              <select
                id="classBoard"
                value={formData.boardId}
                onChange={(event) =>
                  setFormData((previous) => ({
                    ...previous,
                    boardId: event.target.value,
                  }))
                }
                required
                className="w-full h-10 rounded-xl border border-input bg-background px-3 text-sm"
              >
                <option value="">Select examination board</option>

                {BOARD_CATEGORIES.map((category) => {
                  const categoryBoards = ACTIVE_BOARDS.filter(
                    (board) => board.category === category.id
                  );

                  if (!categoryBoards.length) return null;

                  return (
                    <optgroup key={category.id} label={category.label}>
                      {categoryBoards.map((board) => (
                        <option key={board.id} value={board.id}>
                          {board.name}
                        </option>
                      ))}
                    </optgroup>
                  );
                })}
              </select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="className">Class Name *</Label>

              <Input
                id="className"
                placeholder="e.g. Class 9"
                value={formData.name}
                onChange={(event) =>
                  setFormData((previous) => ({
                    ...previous,
                    name: event.target.value,
                  }))
                }
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="classGrade">Grade Number *</Label>

              <select
                id="classGrade"
                value={formData.grade}
                onChange={(event) =>
                  setFormData((previous) => ({
                    ...previous,
                    grade: event.target.value,
                  }))
                }
                required
                className="w-full h-10 rounded-xl border border-input bg-background px-3 text-sm"
              >
                <option value="">Select class</option>

                {[8, 9, 10, 11, 12]
                  .filter((grade) => {
                    if (!formData.boardId) return false;

                    return boardMap
                      .get(formData.boardId)
                      ?.classes.includes(grade);
                  })
                  .map((grade) => (
                    <option key={grade} value={grade}>
                      Class {grade}
                    </option>
                  ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="classDesc">Description (Optional)</Label>

              <Input
                id="classDesc"
                placeholder="Class description"
                value={formData.description}
                onChange={(event) =>
                  setFormData((previous) => ({
                    ...previous,
                    description: event.target.value,
                  }))
                }
              />
            </div>

            <DialogFooter className="pt-3">
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsModalOpen(false)}
                disabled={isSubmitting}
              >
                Cancel
              </Button>

              <Button
                type="submit"
                disabled={
                  isSubmitting ||
                  !formData.boardId ||
                  !formData.grade ||
                  !formData.name.trim()
                }
              >
                {isSubmitting
                  ? "Saving..."
                  : editingClass
                    ? "Save Changes"
                    : "Create Class"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
