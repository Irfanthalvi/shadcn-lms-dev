
import React, { useState, useMemo } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useLms } from "@/context/LmsContext";
import { useAuth } from "@/context/AuthContext";
import {
  ChevronLeft,
  ChevronRight,
  BookOpen,
  Plus,
  Pencil,
  Trash2,
  Layers,
  Search,
  ArrowRight,
  HelpCircle,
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
import { BOARDS, STUDY_MEDIUMS, getBoardById } from "@/data/board-config";
import { getGroupsByClass } from "@/data/academic-groups";
import toast from "react-hot-toast";

const getOptionId = (item) =>
  typeof item === "string" ? item : item?.id || "";

const getOptionName = (item) =>
  typeof item === "string"
    ? item.charAt(0).toUpperCase() + item.slice(1)
    : item?.name || item?.label || item?.title || item?.id || "";

const normalize = (value) => String(value || "").trim().toLowerCase();

export default function ClassSubjectsPage() {
  const { classId } = useParams();
  const navigate = useNavigate();

  const {
    classes,
    subjects,
    chapters,
    quizzes,
    addSubject,
    updateSubject,
    deleteSubject,
  } = useLms();

  const { isAdmin, userProfile } = useAuth();

  const [search, setSearch] = useState("");
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingSubject, setEditingSubject] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [formData, setFormData] = useState({
    name: "",
    code: "",
    description: "",
    classId: classId || "",
    boardId: "",
    groupId: "",
    medium: "english",
  });

  const effectiveClassId =
    classId || userProfile?.classId || "";

  const currentClass = classes.find(
    (item) => String(item.id) === String(effectiveClassId)
  );

  const activeClassId = effectiveClassId || "";

  const currentBoard = currentClass?.boardId
    ? getBoardById(currentClass.boardId)
    : null;

  const availableGroups = useMemo(() => {
    const selectedClass = classes.find(
      (item) => String(item.id) === String(formData.classId)
    );

    if (!selectedClass) return [];

    return getGroupsByClass(Number(selectedClass.grade));
  }, [classes, formData.classId]);

  const studentGroupId =
    userProfile?.groupId ||
    userProfile?.academicGroupId ||
    userProfile?.academicGroup ||
    userProfile?.group ||
    "";

  const studentMedium =
    userProfile?.medium ||
    userProfile?.studyMedium ||
    userProfile?.language ||
    "";

  const classSubjects = useMemo(() => {
    let list = subjects.filter(
      (subject) =>
        String(subject.classId) === String(effectiveClassId)
    );

    if (!isAdmin) {
      const classBoard = currentClass?.boardId;

      list = list.filter((subject) => {
        if (
          subject.boardId &&
          classBoard &&
          String(subject.boardId) !== String(classBoard)
        ) {
          return false;
        }

        // Group-specific subjects require a matching student group.
        if (
          subject.groupId &&
          normalize(subject.groupId) !== "all" &&
          normalize(subject.groupId) !== normalize(studentGroupId)
        ) {
          return false;
        }

        // Medium-specific subjects require a matching student medium.
        if (
          subject.medium &&
          normalize(subject.medium) !== "all" &&
          normalize(subject.medium) !== normalize(studentMedium)
        ) {
          return false;
        }

        return true;
      });
    }

    if (search.trim()) {
      const query = normalize(search);

      list = list.filter(
        (subject) =>
          normalize(subject.name).includes(query) ||
          normalize(subject.code).includes(query) ||
          normalize(subject.description).includes(query)
      );
    }

    return list;
  }, [
    subjects,
    effectiveClassId,
    search,
    isAdmin,
    currentClass,
    studentGroupId,
    studentMedium,
  ]);

  const openAddModal = () => {
    if (!activeClassId) {
      toast.error("Please select a class first.");
      return;
    }

    const selectedClass = classes.find(
      (item) => String(item.id) === String(activeClassId)
    );

    setEditingSubject(null);

    setFormData({
      name: "",
      code: "",
      description: "",
      classId: activeClassId,
      boardId: selectedClass?.boardId || "",
      groupId: "",
      medium: "english",
    });

    setIsModalOpen(true);
  };

  const openEditModal = (subject, event) => {
    event.stopPropagation();

    setEditingSubject(subject);

    setFormData({
      name: subject.name || "",
      code: subject.code || "",
      description: subject.description || "",
      classId: subject.classId || activeClassId,
      boardId: subject.boardId || currentClass?.boardId || "",
      groupId: subject.groupId || "",
      medium: subject.medium || "english",
    });

    setIsModalOpen(true);
  };

  const handleClassChange = (nextClassId) => {
    const selectedClass = classes.find(
      (item) => String(item.id) === String(nextClassId)
    );

    setFormData((previous) => ({
      ...previous,
      classId: nextClassId,
      boardId: selectedClass?.boardId || "",
      groupId: "",
    }));
  };

  const handleDelete = async (subjectId, subjectName, event) => {
    event.stopPropagation();

    const confirmed = window.confirm(
      `Are you sure you want to delete "${subjectName}"? This will also remove its related chapters and quizzes.`
    );

    if (!confirmed) return;

    try {
      await deleteSubject(subjectId);
      toast.success("Subject deleted successfully.");
    } catch (error) {
      console.error(error);
      toast.error("Unable to delete subject.");
    }
  };

  const handleSubmit = async (event) => {
    event.preventDefault();

    if (!formData.name.trim()) {
      toast.error("Subject name is required.");
      return;
    }

    const selectedClass = classes.find(
      (item) => String(item.id) === String(formData.classId)
    );

    if (!selectedClass) {
      toast.error("Please select a valid class.");
      return;
    }

    if (!selectedClass.boardId) {
      toast.error(
        "This class has no examination board assigned. Please assign its board first."
      );
      return;
    }

    if (
      formData.groupId &&
      !availableGroups.some(
        (group) => String(getOptionId(group)) === String(formData.groupId)
      )
    ) {
      toast.error("Please select a valid academic group.");
      return;
    }

    const payload = {
      classId: String(formData.classId),
      boardId: selectedClass.boardId,
      groupId: formData.groupId || "",
      medium: formData.medium || "english",
      name: formData.name.trim(),
      code: formData.code.trim().toUpperCase(),
      description: formData.description.trim(),
    };

    setIsSubmitting(true);

    try {
      if (editingSubject) {
        await updateSubject(editingSubject.id, payload);
        toast.success("Subject updated successfully.");
      } else {
        await addSubject(payload);
        toast.success("Subject added successfully.");
      }

      setIsModalOpen(false);
    } catch (error) {
      console.error(error);
      toast.error("Unable to save subject.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-6 animate-in fade-in duration-300">
      <nav className="flex items-center gap-1.5 text-xs text-muted-foreground flex-wrap">
        <button
          onClick={() => navigate("/classes")}
          className="hover:text-foreground transition-colors font-medium"
        >
          Classes
        </button>

        <ChevronRight className="h-3.5 w-3.5" />

        <span className="text-muted-foreground font-medium">
          {currentClass?.name || "Class"}
        </span>

        <ChevronRight className="h-3.5 w-3.5" />

        <span className="text-foreground font-bold">Subjects</span>
      </nav>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-6 rounded-2xl bg-card border border-border/80 shadow-sm">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs px-2.5 py-0.5 rounded-full font-bold bg-primary/10 text-primary border border-primary/20">
              {currentClass
                ? `Grade ${currentClass.grade || currentClass.name}`
                : "Class not selected"}
            </span>

            {currentBoard && (
              <span className="text-xs px-2.5 py-0.5 rounded-full bg-muted text-muted-foreground">
                {currentBoard.name}
              </span>
            )}
          </div>

          <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-foreground mt-2">
            {currentClass
              ? `${currentClass.name} — Subjects`
              : "Subjects"}
          </h1>

          <p className="text-xs sm:text-sm text-muted-foreground mt-1">
            {isAdmin
              ? "Manage subjects for the selected examination board and class."
              : "Select a subject to view its chapters and quizzes."}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Button
            variant="outline"
            size="sm"
            onClick={() => navigate("/classes")}
            className="gap-1 text-xs h-9 rounded-xl"
          >
            <ChevronLeft className="w-4 h-4" />
            Classes
          </Button>

          {isAdmin && (
            <Button
              size="sm"
              onClick={openAddModal}
              className="gap-1.5 text-xs font-bold h-9 rounded-xl"
            >
              <Plus className="w-4 h-4" />
              Add Subject
            </Button>
          )}
        </div>
      </div>

      <div className="flex items-center justify-between gap-4 p-3.5 rounded-2xl bg-card border border-border/80 shadow-sm">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />

          <Input
            placeholder="Search subjects by name or code..."
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            className="pl-9 h-9 text-xs rounded-xl"
          />
        </div>

        <div className="text-xs text-muted-foreground font-medium">
          {classSubjects.length} Subject
          {classSubjects.length !== 1 ? "s" : ""}
        </div>
      </div>

      {!currentClass ? (
        <div className="text-center py-16 px-4 bg-card border border-dashed border-border rounded-2xl">
          <BookOpen className="w-12 h-12 text-muted-foreground/60 mx-auto mb-3" />
          <h3 className="text-base font-bold">Class not found</h3>
          <p className="text-xs text-muted-foreground mt-1">
            Please return to Classes and select a valid class.
          </p>
          <Button
            onClick={() => navigate("/classes")}
            className="mt-4"
            variant="outline"
          >
            Back to Classes
          </Button>
        </div>
      ) : classSubjects.length === 0 ? (
        <div className="text-center py-16 px-4 bg-card border border-dashed border-border rounded-2xl space-y-4">
          <BookOpen className="w-12 h-12 text-muted-foreground/60 mx-auto" />

          <div className="max-w-sm mx-auto space-y-1">
            <h3 className="text-base font-bold text-foreground">
              {search
                ? "No matching subjects found"
                : "No subjects added yet"}
            </h3>

            <p className="text-xs text-muted-foreground">
              {search
                ? "Try adjusting your search query."
                : isAdmin
                  ? `Add the first subject for ${currentClass.name}.`
                  : "No matching subjects have been published for your class, group and medium yet."}
            </p>
          </div>

          {isAdmin && (
            <Button
              onClick={openAddModal}
              className="gap-2 text-xs rounded-xl"
            >
              <Plus className="w-4 h-4" />
              Add Subject
            </Button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {classSubjects.map((subject) => {
            const subjectChapters = chapters.filter(
              (chapter) =>
                String(chapter.subjectId) === String(subject.id) &&
                String(chapter.classId) === String(subject.classId)
            );

            const subjectQuizzes = quizzes.filter(
              (quiz) =>
                String(quiz.subjectId) === String(subject.id) &&
                String(quiz.classId) === String(subject.classId)
            );

            const parentClass = classes.find(
              (item) => String(item.id) === String(subject.classId)
            );

            const board = subject.boardId
              ? getBoardById(subject.boardId)
              : null;

            return (
              <div
                key={subject.id}
                onClick={() =>
                  navigate(
                    `/classes/${subject.classId}/subjects/${subject.id}/chapters`
                  )
                }
                className="group relative bg-card text-card-foreground border border-border/80 rounded-3xl p-6 sm:p-7 hover:border-primary/50 hover:shadow-xl hover:-translate-y-1 transition-all duration-300 cursor-pointer flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between mb-4">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-mono font-bold px-3 py-1 rounded-full bg-primary/10 text-primary border border-primary/20">
                        {subject.code || "SUB"}
                      </span>

                      {board && (
                        <span className="text-xs font-semibold text-muted-foreground">
                          {board.name}
                        </span>
                      )}
                    </div>

                    {isAdmin && (
                      <div
                        className="flex items-center gap-1 opacity-90 group-hover:opacity-100 transition"
                        onClick={(event) => event.stopPropagation()}
                      >
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-muted-foreground hover:text-foreground rounded-lg"
                          onClick={(event) =>
                            openEditModal(subject, event)
                          }
                          title="Edit Subject"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </Button>

                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-muted-foreground hover:text-destructive hover:bg-destructive/10 rounded-lg"
                          onClick={(event) =>
                            handleDelete(
                              subject.id,
                              subject.name,
                              event
                            )
                          }
                          title="Delete Subject"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </Button>
                      </div>
                    )}
                  </div>

                  <h2 className="text-2xl font-black text-foreground group-hover:text-primary transition-colors">
                    {subject.name}
                  </h2>

                  <p className="text-xs text-muted-foreground mt-1 line-clamp-2 leading-relaxed">
                    {subject.description ||
                      "Subject chapters, study material and assessments."}
                  </p>

                  <div className="flex flex-wrap gap-1.5 mt-3">
                    {subject.groupId && (
                      <span className="text-[10px] px-2 py-1 rounded-full bg-muted text-muted-foreground">
                        Group: {subject.groupId}
                      </span>
                    )}

                    {subject.medium && (
                      <span className="text-[10px] px-2 py-1 rounded-full bg-muted text-muted-foreground">
                        Medium: {subject.medium}
                      </span>
                    )}
                  </div>
                </div>

                <div className="mt-6 pt-4 border-t border-border/60 flex items-center justify-between text-xs">
                  <div className="flex items-center gap-3 text-muted-foreground font-medium">
                    <span className="flex items-center gap-1">
                      <Layers className="w-3.5 h-3.5 text-primary" />
                      {subjectChapters.length} Chapters
                    </span>

                    <span className="flex items-center gap-1">
                      <HelpCircle className="w-3.5 h-3.5 text-primary" />
                      {subjectQuizzes.length} Quizzes
                    </span>
                  </div>

                  <span className="font-semibold text-primary inline-flex items-center gap-1 group-hover:translate-x-0.5 transition-transform">
                    Chapters
                    <ArrowRight className="w-3.5 h-3.5" />
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {isAdmin && (
        <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
          <DialogContent className="sm:max-w-md rounded-2xl max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>
                {editingSubject ? "Edit Subject" : "Add New Subject"}
              </DialogTitle>
            </DialogHeader>

            <form onSubmit={handleSubmit} className="space-y-4 py-2">
              <div className="space-y-1.5">
                <Label htmlFor="subClass">Target Class *</Label>

                <select
                  id="subClass"
                  value={formData.classId}
                  onChange={(event) =>
                    handleClassChange(event.target.value)
                  }
                  className="w-full h-9 rounded-md border border-input bg-background px-3 text-xs"
                  required
                >
                  <option value="">Select class</option>

                  {classes.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name} — Grade {item.grade}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <Label>Examination Board</Label>

                <div className="w-full min-h-9 rounded-md border border-input bg-muted/40 px-3 py-2 text-xs">
                  {formData.boardId
                    ? getBoardById(formData.boardId)?.name ||
                      formData.boardId
                    : "No board assigned to this class"}
                </div>

                <p className="text-[11px] text-muted-foreground">
                  The board is inherited from the selected class.
                </p>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="subjectGroup">
                  Academic Group
                </Label>

                <select
                  id="subjectGroup"
                  value={formData.groupId}
                  onChange={(event) =>
                    setFormData((previous) => ({
                      ...previous,
                      groupId: event.target.value,
                    }))
                  }
                  className="w-full h-9 rounded-md border border-input bg-background px-3 text-xs"
                >
                  <option value="">All groups / General subject</option>

                  {availableGroups.map((group) => (
                    <option
                      key={getOptionId(group)}
                      value={getOptionId(group)}
                    >
                      {getOptionName(group)}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="subjectMedium">Study Medium *</Label>

                <select
                  id="subjectMedium"
                  value={formData.medium}
                  onChange={(event) =>
                    setFormData((previous) => ({
                      ...previous,
                      medium: event.target.value,
                    }))
                  }
                  className="w-full h-9 rounded-md border border-input bg-background px-3 text-xs"
                  required
                >
                  {STUDY_MEDIUMS.map((medium) => (
                    <option
                      key={getOptionId(medium)}
                      value={getOptionId(medium)}
                    >
                      {getOptionName(medium)}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="subjectName">Subject Name *</Label>

                <Input
                  id="subjectName"
                  placeholder="e.g. Physics or Chemistry"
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
                <Label htmlFor="subjectCode">
                  Subject Code
                </Label>

                <Input
                  id="subjectCode"
                  placeholder="e.g. PHY"
                  value={formData.code}
                  onChange={(event) =>
                    setFormData((previous) => ({
                      ...previous,
                      code: event.target.value,
                    }))
                  }
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="subjectDesc">Description</Label>

                <Input
                  id="subjectDesc"
                  placeholder="Subject description"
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
                  disabled={isSubmitting || !formData.classId}
                >
                  {isSubmitting
                    ? "Saving..."
                    : editingSubject
                      ? "Save Changes"
                      : "Create Subject"}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
