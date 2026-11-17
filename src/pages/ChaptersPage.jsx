
import React, { useState, useMemo, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useLms } from "@/context/LmsContext";
import { useAuth } from "@/context/AuthContext";
import {
  Layers,
  BookOpen,
  PlayCircle,
  Search,
  Plus,
  Pencil,
  Trash2,
  Bookmark,
  BookmarkCheck,
  FileText,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import toast from "react-hot-toast";

const normalize = (value) =>
  String(value ?? "").trim().toLowerCase();

const sameId = (a, b) =>
  String(a ?? "") === String(b ?? "");

const getProfileValue = (profile, ...keys) => {
  for (const key of keys) {
    if (profile?.[key] !== undefined && profile?.[key] !== null && profile[key] !== "") {
      return profile[key];
    }
  }
  return "";
};

const getInheritedValue = (item, parent, ...keys) => {
  for (const key of keys) {
    if (item?.[key] !== undefined && item?.[key] !== null && item[key] !== "") {
      return item[key];
    }

    if (parent?.[key] !== undefined && parent?.[key] !== null && parent[key] !== "") {
      return parent[key];
    }
  }

  return "";
};

export default function ChaptersPage() {
  const navigate = useNavigate();

  const {
    classes = [],
    subjects = [],
    books = [],
    chapters = [],
    quizzes = [],
    addChapter,
    updateChapter,
    deleteChapter,
    toggleBookmark,
    isBookmarked,
  } = useLms();

  const { userProfile, isAdmin } = useAuth();

  const [search, setSearch] = useState("");
  const [selectedClass, setSelectedClass] = useState("all");
  const [selectedSubject, setSelectedSubject] = useState("all");

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingChapter, setEditingChapter] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const emptyForm = {
    title: "",
    chapterNumber: 1,
    classId: "",
    subjectId: "",
    description: "",
    theoryNotes: "",
    keyFormulas: "",
    learningObjectives: "",
    videoUrl: "",
    textbookContent: "",
  };

  const [formData, setFormData] = useState(emptyForm);

  const studentClassId = !isAdmin
    ? getProfileValue(userProfile, "classId")
    : "";

  const studentBoardId = !isAdmin
    ? getProfileValue(userProfile, "boardId", "board")
    : "";

  const studentGroupId = !isAdmin
    ? getProfileValue(userProfile, "groupId", "academicGroupId", "group")
    : "";

  const studentMedium = !isAdmin
    ? getProfileValue(userProfile, "medium", "studyMedium")
    : "";

  const studentHasValidClass = Boolean(
    studentClassId &&
    classes.some((item) => sameId(item.id, studentClassId))
  );

  const studentClass = useMemo(
    () => classes.find((item) => sameId(item.id, studentClassId)),
    [classes, studentClassId]
  );

  useEffect(() => {
    if (!isAdmin && studentClassId) {
      setSelectedClass(String(studentClassId));
    }
  }, [isAdmin, studentClassId]);

  const getChapterMetadata = (chapter) => {
    const subject = subjects.find(
      (item) => sameId(item.id, chapter.subjectId)
    );

    const classItem = classes.find(
      (item) => sameId(item.id, chapter.classId)
    );

    const book = books.find(
      (item) => sameId(item.id, chapter.bookId)
    );

    return { subject, classItem, book };
  };

  const isChapterAllowedForStudent = (chapter) => {
    if (isAdmin) return true;

    if (!studentHasValidClass) return false;

    if (!sameId(chapter.classId, studentClassId)) {
      return false;
    }

    const { subject, classItem, book } = getChapterMetadata(chapter);

    if (!subject || !classItem) return false;

    const boardId = getInheritedValue(
      book,
      subject,
      "boardId"
    ) || classItem.boardId || "";

    const groupId = getInheritedValue(
      book,
      subject,
      "groupId"
    );

    const medium = getInheritedValue(
      book,
      subject,
      "medium"
    );

    const profileBoard = studentBoardId ||
      studentClass?.boardId ||
      "";

    if (
      boardId &&
      profileBoard &&
      normalize(boardId) !== normalize(profileBoard)
    ) {
      return false;
    }

    if (
      boardId &&
      !profileBoard
    ) {
      return false;
    }

    if (
      groupId &&
      (!studentGroupId || normalize(groupId) !== normalize(studentGroupId))
    ) {
      return false;
    }

    if (
      medium &&
      (!studentMedium || normalize(medium) !== normalize(studentMedium))
    ) {
      return false;
    }

    return true;
  };

  const availableSubjects = useMemo(() => {
    if (!isAdmin) {
      return subjects.filter(
        (subject) => sameId(subject.classId, studentClassId)
      );
    }

    if (selectedClass === "all") {
      return subjects;
    }

    return subjects.filter(
      (subject) => sameId(subject.classId, selectedClass)
    );
  }, [subjects, isAdmin, selectedClass, studentClassId]);

  const filteredChapters = useMemo(() => {
    const query = normalize(search);

    return chapters.filter((chapter) => {
      if (!isAdmin) {
        if (!isChapterAllowedForStudent(chapter)) {
          return false;
        }
      } else if (
        selectedClass !== "all" &&
        !sameId(chapter.classId, selectedClass)
      ) {
        return false;
      }

      if (
        selectedSubject !== "all" &&
        !sameId(chapter.subjectId, selectedSubject)
      ) {
        return false;
      }

      if (query) {
        const matchesSearch =
          normalize(chapter.title).includes(query) ||
          normalize(chapter.description).includes(query) ||
          String(chapter.chapterNumber ?? "").includes(query);

        if (!matchesSearch) return false;
      }

      return true;
    });
  }, [
    chapters,
    isAdmin,
    selectedClass,
    selectedSubject,
    search,
    studentClassId,
    studentBoardId,
    studentGroupId,
    studentMedium,
    studentHasValidClass,
    classes,
    subjects,
    books,
  ]);

  const getNextChapterNumber = (classId, subjectId) => {
    const numbers = chapters
      .filter(
        (chapter) =>
          sameId(chapter.classId, classId) &&
          sameId(chapter.subjectId, subjectId)
      )
      .map((chapter) => Number(chapter.chapterNumber))
      .filter((number) => Number.isInteger(number) && number > 0);

    return numbers.length ? Math.max(...numbers) + 1 : 1;
  };

  const openAddModal = () => {
    if (!classes.length || !subjects.length) {
      toast.error("Please create a class and subject first.");
      return;
    }

    const initialClassId =
      selectedClass !== "all"
        ? selectedClass
        : classes[0]?.id || "";

    const initialSubject = subjects.find(
      (subject) => sameId(subject.classId, initialClassId)
    );

    if (!initialSubject) {
      toast.error("Please create a subject for the selected class first.");
      return;
    }

    setEditingChapter(null);

    setFormData({
      ...emptyForm,
      classId: String(initialClassId),
      subjectId: String(initialSubject.id),
      chapterNumber: getNextChapterNumber(
        initialClassId,
        initialSubject.id
      ),
    });

    setIsModalOpen(true);
  };

  const openEditModal = (chapter, event) => {
    event.stopPropagation();

    setEditingChapter(chapter);

    setFormData({
      title: chapter.title || "",
      chapterNumber: chapter.chapterNumber || 1,
      classId: String(chapter.classId || ""),
      subjectId: String(chapter.subjectId || ""),
      description: chapter.description || "",
      theoryNotes: chapter.theoryNotes || "",
      keyFormulas: chapter.keyFormulas || "",
      learningObjectives: Array.isArray(chapter.learningObjectives)
        ? chapter.learningObjectives.join("\n")
        : chapter.learningObjectives || "",
      videoUrl: chapter.videoUrl || "",
      textbookContent: chapter.textbookContent || "",
    });

    setIsModalOpen(true);
  };

  const handleDelete = async (chapterId, title, event) => {
    event.stopPropagation();

    const confirmed = window.confirm(
      `Are you sure you want to delete chapter "${title}"?`
    );

    if (!confirmed) return;

    try {
      await deleteChapter(chapterId);
      toast.success("Chapter deleted successfully.");
    } catch (error) {
      console.error("Delete chapter failed:", error);
      toast.error(error?.message || "Failed to delete chapter.");
    }
  };

  const handleSubmit = async (event) => {
    event.preventDefault();

    if (!formData.title.trim()) {
      toast.error("Please provide a chapter title.");
      return;
    }

    if (!formData.classId || !formData.subjectId) {
      toast.error("Please select a class and subject.");
      return;
    }

    const selectedClassExists = classes.some(
      (item) => sameId(item.id, formData.classId)
    );

    const selectedSubjectExists = subjects.some(
      (item) =>
        sameId(item.id, formData.subjectId) &&
        sameId(item.classId, formData.classId)
    );

    if (!selectedClassExists) {
      toast.error("Selected class does not exist.");
      return;
    }

    if (!selectedSubjectExists) {
      toast.error("Selected subject does not belong to this class.");
      return;
    }

    const chapterNumber = Number(formData.chapterNumber);

    if (!Number.isInteger(chapterNumber) || chapterNumber < 1) {
      toast.error("Chapter number must be a positive whole number.");
      return;
    }

    const duplicateNumber = chapters.some(
      (chapter) =>
        sameId(chapter.classId, formData.classId) &&
        sameId(chapter.subjectId, formData.subjectId) &&
        Number(chapter.chapterNumber) === chapterNumber &&
        !sameId(chapter.id, editingChapter?.id)
    );

    if (duplicateNumber) {
      toast.error("This chapter number already exists for the selected subject.");
      return;
    }

    const learningObjectives = formData.learningObjectives
      .split("\n")
      .map((item) => item.trim())
      .filter(Boolean);

    const payload = {
      title: formData.title.trim(),
      chapterNumber,
      classId: formData.classId,
      subjectId: formData.subjectId,
      description: formData.description.trim(),
      theoryNotes: formData.theoryNotes.trim(),
      keyFormulas: formData.keyFormulas.trim(),
      learningObjectives,
      videoUrl: formData.videoUrl.trim(),
      textbookContent: formData.textbookContent.trim(),
      ...(editingChapter?.bookId
        ? { bookId: editingChapter.bookId }
        : {}),
    };

    setIsSubmitting(true);

    try {
      if (editingChapter) {
        await updateChapter(editingChapter.id, payload);
        toast.success("Chapter updated successfully.");
      } else {
        await addChapter(payload);
        toast.success("Chapter created successfully.");
      }

      setIsModalOpen(false);
      setEditingChapter(null);
      setFormData(emptyForm);
    } catch (error) {
      console.error("Save chapter failed:", error);
      toast.error(error?.message || "Failed to save chapter.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleClassChange = (classId) => {
    const firstSubject = subjects.find(
      (subject) => sameId(subject.classId, classId)
    );

    setFormData((previous) => ({
      ...previous,
      classId,
      subjectId: firstSubject?.id ? String(firstSubject.id) : "",
      chapterNumber: firstSubject
        ? getNextChapterNumber(classId, firstSubject.id)
        : 1,
    }));
  };

  if (!isAdmin && !studentHasValidClass) {
    return (
      <div className="p-6 max-w-3xl mx-auto">
        <div className="rounded-2xl border border-border bg-card p-8 text-center">
          <Layers className="w-10 h-10 text-muted-foreground mx-auto mb-3" />
          <h2 className="font-bold text-lg text-foreground">
            Class information unavailable
          </h2>
          <p className="text-sm text-muted-foreground mt-2">
            Your enrolled class could not be verified. Please contact your administrator.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-6 animate-in fade-in duration-300">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border pb-5">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs px-2.5 py-0.5 rounded-full font-bold bg-primary/10 text-primary border border-primary/20">
              Chapters &amp; Learning Outcomes
            </span>

            {!isAdmin && userProfile?.className && (
              <span className="text-xs px-2.5 py-0.5 rounded-full font-semibold bg-secondary text-secondary-foreground border border-border">
                {userProfile.className}
              </span>
            )}
          </div>

          <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-foreground mt-1.5">
            {isAdmin ? "Curriculum Chapters Bank" : "My Course Chapters"}
          </h1>

          <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
            {isAdmin
              ? "Publish, organize, and manage chapter notes, formulas, and assessments across all subjects."
              : "Review chapter-by-chapter theory, formulas, and self-assessment quizzes for your enrolled class."}
          </p>
        </div>

        {isAdmin && (
          <Button
            onClick={openAddModal}
            className="text-xs h-9 rounded-xl font-bold bg-primary text-primary-foreground shadow-sm shadow-primary/20 gap-1.5 shrink-0"
          >
            <Plus className="w-4 h-4" />
            Add Chapter
          </Button>
        )}
      </div>

      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 p-3.5 rounded-2xl bg-card border border-border/80 shadow-sm">
        <div className="relative flex-1 w-full max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input
            placeholder="Search chapters by title or keyword..."
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            className="pl-9 h-9 text-xs rounded-xl"
          />
        </div>

        <div className="flex items-center gap-2.5 w-full sm:w-auto flex-wrap">
          {isAdmin && (
            <select
              value={selectedClass}
              onChange={(event) => {
                setSelectedClass(event.target.value);
                setSelectedSubject("all");
              }}
              className="h-9 rounded-xl border border-input bg-background px-3 text-xs text-foreground focus:outline-none font-medium"
            >
              <option value="all">All Classes</option>
              {classes.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          )}

          <select
            value={selectedSubject}
            onChange={(event) => setSelectedSubject(event.target.value)}
            className="h-9 rounded-xl border border-input bg-background px-3 text-xs text-foreground focus:outline-none font-medium"
          >
            <option value="all">All Subjects</option>
            {availableSubjects.map((subject) => (
              <option key={subject.id} value={subject.id}>
                {subject.name} ({subject.code || subject.classId})
              </option>
            ))}
          </select>
        </div>
      </div>

      {filteredChapters.length === 0 ? (
        <div className="text-center py-16 px-4 bg-card border border-dashed border-border rounded-2xl space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-primary/10 text-primary flex items-center justify-center mx-auto">
            <Layers className="w-7 h-7" />
          </div>

          <div>
            <h3 className="text-base font-bold text-foreground">
              No chapters available
            </h3>
            <p className="text-xs text-muted-foreground max-w-md mx-auto mt-1">
              {!isAdmin
                ? "No chapters match your enrolled class and admission details. Contact your teacher if you think content is missing."
                : "No chapters have been registered matching your criteria. Click Add Chapter to create one."}
            </p>
          </div>

          {isAdmin && (
            <Button
              onClick={openAddModal}
              size="sm"
              className="rounded-xl font-bold text-xs gap-1.5"
            >
              <Plus className="w-4 h-4" />
              Add Chapter
            </Button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredChapters.map((chapter) => {
            const matchClass = classes.find(
              (item) => sameId(item.id, chapter.classId)
            );

            const matchSubject = subjects.find(
              (item) => sameId(item.id, chapter.subjectId)
            );

            const chapterQuizzes = quizzes.filter(
              (quiz) =>
                sameId(quiz.chapterId, chapter.id) &&
                sameId(quiz.classId, chapter.classId)
            );

            const bookmarked = isBookmarked
              ? isBookmarked(chapter.id)
              : false;

            return (
              <div
                key={chapter.id}
                className="group p-5 rounded-2xl bg-card border border-border/80 hover:border-primary/50 hover:shadow-lg transition-all duration-200 flex flex-col justify-between relative overflow-hidden"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-md bg-primary/10 text-primary border border-primary/20">
                        {matchSubject?.name || "Subject"}
                      </span>

                      <span className="text-[10px] font-medium px-2 py-0.5 rounded-md bg-muted text-muted-foreground">
                        {matchClass?.name || "Class"}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        if (toggleBookmark) {
                          toggleBookmark(chapter.id);
                        }
                      }}
                      className="p-1 text-muted-foreground hover:text-primary transition-colors"
                      title={bookmarked ? "Remove Bookmark" : "Save Bookmark"}
                    >
                      {bookmarked ? (
                        <BookmarkCheck className="w-4 h-4 text-primary" />
                      ) : (
                        <Bookmark className="w-4 h-4" />
                      )}
                    </button>
                  </div>

                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-teal-600/15 to-cyan-500/15 text-primary border border-primary/20 flex items-center justify-center shrink-0 font-black text-xs shadow-xs">
                      Ch {chapter.chapterNumber}
                    </div>

                    <div className="min-w-0">
                      <h3 className="font-bold text-sm text-foreground group-hover:text-primary transition-colors line-clamp-1">
                        {chapter.title}
                      </h3>

                      <p className="text-xs text-muted-foreground line-clamp-2 mt-0.5">
                        {chapter.description || "Chapter notes and learning content."}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 pt-2 text-[11px] text-muted-foreground border-t border-border/60">
                    <span className="flex items-center gap-1">
                      <FileText className="w-3.5 h-3.5 text-primary" />
                      {Array.isArray(chapter.learningObjectives)
                        ? `${chapter.learningObjectives.length} SLOs`
                        : "Detailed Notes"}
                    </span>

                    <span>•</span>

                    <span className="flex items-center gap-1">
                      <PlayCircle className="w-3.5 h-3.5 text-cyan-500" />
                      {chapterQuizzes.length} Quizzes
                    </span>
                  </div>
                </div>

                <div className="mt-4 pt-3 border-t border-border/60 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 flex-1">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        navigate(
                          `/classes/${chapter.classId}/subjects/${chapter.subjectId}/chapters/${chapter.id}/content`
                        )
                      }
                      className="text-xs font-semibold rounded-xl h-8 gap-1.5 flex-1"
                    >
                      <BookOpen className="w-3.5 h-3.5 text-primary" />
                      Study Notes
                    </Button>

                    <Button
                      size="sm"
                      onClick={() =>
                        navigate(
                          `/classes/${chapter.classId}/subjects/${chapter.subjectId}/chapters/${chapter.id}/quiz`
                        )
                      }
                      className="text-xs font-bold rounded-xl h-8 gap-1.5 shadow-xs"
                    >
                      <PlayCircle className="w-3.5 h-3.5" />
                      Quiz
                    </Button>
                  </div>

                  {isAdmin && (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={(event) => openEditModal(chapter, event)}
                        className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted"
                        title="Edit Chapter"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={(event) =>
                          handleDelete(chapter.id, chapter.title, event)
                        }
                        className="p-1.5 rounded-lg text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                        title="Delete Chapter"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Dialog
        open={isModalOpen}
        onOpenChange={(open) => {
          if (!isSubmitting) setIsModalOpen(open);
        }}
      >
        <DialogContent className="max-w-md sm:max-w-lg rounded-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Layers className="w-5 h-5 text-primary" />
              {editingChapter ? "Edit Chapter" : "Add Chapter"}
            </DialogTitle>
          </DialogHeader>

          <form onSubmit={handleSubmit} className="space-y-3.5 py-2 text-xs">
            <div className="grid grid-cols-3 gap-3">
              <div className="col-span-2 space-y-1">
                <Label className="text-xs font-bold">Chapter Title</Label>
                <Input
                  placeholder="e.g. Physical Quantities & Measurement"
                  value={formData.title}
                  onChange={(event) =>
                    setFormData({
                      ...formData,
                      title: event.target.value,
                    })
                  }
                  className="h-9 text-xs rounded-xl"
                  required
                />
              </div>

              <div className="space-y-1">
                <Label className="text-xs font-bold">Number</Label>
                <Input
                  type="number"
                  min={1}
                  step={1}
                  value={formData.chapterNumber}
                  onChange={(event) =>
                    setFormData({
                      ...formData,
                      chapterNumber: event.target.value,
                    })
                  }
                  className="h-9 text-xs rounded-xl"
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs font-bold">Target Class</Label>
                <select
                  value={formData.classId}
                  onChange={(event) => handleClassChange(event.target.value)}
                  className="w-full h-9 rounded-xl border border-input bg-background px-3 text-xs text-foreground focus:outline-none"
                  required
                >
                  <option value="" disabled>
                    Select Class...
                  </option>

                  {classes.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <Label className="text-xs font-bold">Subject</Label>
                <select
                  value={formData.subjectId}
                  onChange={(event) => {
                    const subjectId = event.target.value;

                    setFormData((previous) => ({
                      ...previous,
                      subjectId,
                      chapterNumber: getNextChapterNumber(
                        previous.classId,
                        subjectId
                      ),
                    }));
                  }}
                  className="w-full h-9 rounded-xl border border-input bg-background px-3 text-xs text-foreground focus:outline-none"
                  required
                >
                  <option value="" disabled>
                    Select Subject...
                  </option>

                  {subjects
                    .filter((subject) =>
                      sameId(subject.classId, formData.classId)
                    )
                    .map((subject) => (
                      <option key={subject.id} value={subject.id}>
                        {subject.name} ({subject.code || subject.classId})
                      </option>
                    ))}
                </select>
              </div>
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-bold">
                YouTube Video URL / ID (optional)
              </Label>
              <Input
                placeholder="https://www.youtube.com/watch?v=... or 11-char ID"
                value={formData.videoUrl}
                onChange={(event) =>
                  setFormData({
                    ...formData,
                    videoUrl: event.target.value,
                  })
                }
                className="h-9 text-xs rounded-xl"
              />
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-bold">
                Description / Summary
              </Label>
              <Textarea
                rows={2}
                placeholder="Overview of the chapter..."
                value={formData.description}
                onChange={(event) =>
                  setFormData({
                    ...formData,
                    description: event.target.value,
                  })
                }
                className="text-xs rounded-xl"
              />
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-bold">
                Textbook Content (optional)
              </Label>
              <Textarea
                rows={3}
                placeholder="Transcribed reading content for the textbook reader..."
                value={formData.textbookContent}
                onChange={(event) =>
                  setFormData({
                    ...formData,
                    textbookContent: event.target.value,
                  })
                }
                className="text-xs rounded-xl"
              />
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-bold">
                Theory Notes & Concepts (optional)
              </Label>
              <Textarea
                rows={3}
                placeholder="Core theory notes, summaries, and key definitions..."
                value={formData.theoryNotes}
                onChange={(event) =>
                  setFormData({
                    ...formData,
                    theoryNotes: event.target.value,
                  })
                }
                className="text-xs rounded-xl"
              />
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-bold">
                Student Learning Outcomes (SLOs - one per line)
              </Label>
              <Textarea
                rows={3}
                placeholder={"Define physical quantities\nDifferentiate between base and derived units\nDescribe measuring instruments"}
                value={formData.learningObjectives}
                onChange={(event) =>
                  setFormData({
                    ...formData,
                    learningObjectives: event.target.value,
                  })
                }
                className="text-xs rounded-xl font-mono"
              />
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-bold">
                Key Formulas / Expressions
              </Label>
              <Input
                placeholder="e.g. Least Count = Pitch / Total Divisions"
                value={formData.keyFormulas}
                onChange={(event) =>
                  setFormData({
                    ...formData,
                    keyFormulas: event.target.value,
                  })
                }
                className="h-9 text-xs rounded-xl"
              />
            </div>

            <DialogFooter className="pt-2">
              <Button
                type="button"
                variant="outline"
                disabled={isSubmitting}
                onClick={() => setIsModalOpen(false)}
                className="text-xs rounded-xl"
              >
                Cancel
              </Button>

              <Button
                type="submit"
                disabled={isSubmitting}
                className="text-xs font-bold rounded-xl"
              >
                {isSubmitting
                  ? "Saving..."
                  : editingChapter
                    ? "Save Changes"
                    : "Create Chapter"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
