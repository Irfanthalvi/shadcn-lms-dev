
import React, { useState, useMemo } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useLms } from "@/context/LmsContext";
import { useAuth } from "@/context/AuthContext";
import {
  ChevronLeft,
  ChevronRight,
  Plus,
  Pencil,
  Trash2,
  BookOpen,
  PlayCircle,
  Bookmark,
  BookmarkCheck,
  CheckCircle2,
  Video,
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

const normalizeId = (value) =>
  String(value ?? "").trim().toLowerCase();

const getStudentGroup = (profile) =>
  profile?.groupId ||
  profile?.academicGroupId ||
  profile?.academicGroup?.id ||
  profile?.academicGroup ||
  profile?.group?.id ||
  profile?.group ||
  "";

const getStudentMedium = (profile) =>
  profile?.medium ||
  profile?.studyMedium ||
  profile?.language ||
  "";

const getMetadataValue = (item, parent, key) =>
  item?.[key] || parent?.[key] || "";

export default function SubjectChaptersPage() {
  const { classId, subjectId, bookId } = useParams();
  const navigate = useNavigate();

  const {
    classes = [],
    subjects = [],
    books = [],
    chapters = [],
    quizzes = [],
    studentAttempts = [],
    loadingLms,
    toggleBookmark,
    isBookmarked,
    addChapter,
    updateChapter,
    deleteChapter,
  } = useLms();

  const { user, isAdmin, userProfile } = useAuth();

  const currentClass = useMemo(
    () =>
      classes.find(
        (item) => normalizeId(item.id) === normalizeId(classId)
      ) || null,
    [classes, classId]
  );

  const currentSubject = useMemo(
    () =>
      subjects.find(
        (item) =>
          normalizeId(item.id) === normalizeId(subjectId) &&
          normalizeId(item.classId) === normalizeId(classId)
      ) || null,
    [subjects, subjectId, classId]
  );

  const currentBook = useMemo(
    () =>
      bookId
        ? books.find(
            (item) =>
              normalizeId(item.id) === normalizeId(bookId) &&
              normalizeId(item.classId) === normalizeId(classId) &&
              normalizeId(item.subjectId) === normalizeId(subjectId)
          ) || null
        : null,
    [books, bookId, classId, subjectId]
  );

  const studentClassId = normalizeId(
    userProfile?.classId || userProfile?.admissionClassId
  );

  const studentBoardId = normalizeId(
    userProfile?.boardId || userProfile?.admissionBoardId
  );

  const studentGroupId = normalizeId(getStudentGroup(userProfile));
  const studentMedium = normalizeId(getStudentMedium(userProfile));

  const isValidRoute = Boolean(
    currentClass &&
    currentSubject &&
    normalizeId(currentSubject.classId) === normalizeId(classId) &&
    (!bookId || currentBook)
  );

  const studentHasAccessToClass =
    isAdmin ||
    Boolean(
      studentClassId &&
      studentClassId === normalizeId(classId)
    );

  const matchesStudentOptions = (chapter) => {
    if (isAdmin) return true;

    if (!studentHasAccessToClass) return false;

    const parentBook = chapter.bookId
      ? books.find(
          (book) =>
            normalizeId(book.id) === normalizeId(chapter.bookId)
        )
        : null;

    const boardId = normalizeId(
      getMetadataValue(chapter, parentBook, "boardId") ||
      currentSubject?.boardId ||
      currentClass?.boardId
    );

    const groupId = normalizeId(
      getMetadataValue(chapter, parentBook, "groupId") ||
      currentSubject?.groupId
    );

    const medium = normalizeId(
      getMetadataValue(chapter, parentBook, "medium") ||
      currentSubject?.medium
    );

    if (boardId) {
      if (!studentBoardId || boardId !== studentBoardId) {
        return false;
      }
    }

    if (groupId && groupId !== "all") {
      if (!studentGroupId || groupId !== studentGroupId) {
        return false;
      }
    }

    if (medium && medium !== "all") {
      if (!studentMedium || medium !== studentMedium) {
        return false;
      }
    }

    return true;
  };

  const subjectChapters = useMemo(() => {
    if (!isValidRoute) return [];

    return chapters
      .filter((chapter) => {
        const sameClass =
          normalizeId(chapter.classId) === normalizeId(classId);

        const sameSubject =
          normalizeId(chapter.subjectId) === normalizeId(subjectId);

        if (!sameClass || !sameSubject) return false;

        // Book route: show only chapters belonging to this exact book.
        if (bookId) {
          return normalizeId(chapter.bookId) === normalizeId(bookId);
        }

        // Subject route: allow legacy subject-level chapters
        // and chapters belonging to books of this subject.
        if (!chapter.bookId) return true;

        const chapterBook = books.find(
          (book) =>
            normalizeId(book.id) === normalizeId(chapter.bookId)
        );

        return Boolean(
          chapterBook &&
          normalizeId(chapterBook.classId) === normalizeId(classId) &&
          normalizeId(chapterBook.subjectId) === normalizeId(subjectId)
        );
      })
      .filter(matchesStudentOptions)
      .sort(
        (a, b) =>
          Number(a.chapterNumber || 0) -
          Number(b.chapterNumber || 0)
      );
  }, [
    chapters,
    books,
    classId,
    subjectId,
    bookId,
    isValidRoute,
    isAdmin,
    studentHasAccessToClass,
    studentBoardId,
    studentGroupId,
    studentMedium,
    currentSubject,
    currentClass,
  ]);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingChapter, setEditingChapter] = useState(null);

  const [formData, setFormData] = useState({
    chapterNumber: "",
    title: "",
    description: "",
    theoryNotes: "",
    keyFormulas: "",
    videoUrl: "",
    textbookContent: "",
  });

  const [isSubmitting, setIsSubmitting] = useState(false);

  const getNextChapterNumber = () => {
    const usedNumbers = subjectChapters
      .map((chapter) => Number(chapter.chapterNumber || 0))
      .filter((number) => Number.isInteger(number) && number > 0);

    return usedNumbers.length
      ? Math.max(...usedNumbers) + 1
      : 1;
  };

  const openAddModal = () => {
    if (!isAdmin) {
      toast.error("Only administrators can add chapters.");
      return;
    }

    if (!isValidRoute) {
      toast.error("Invalid class, subject or book.");
      return;
    }

    setEditingChapter(null);

    setFormData({
      chapterNumber: String(getNextChapterNumber()),
      title: "",
      description: "",
      theoryNotes: "",
      keyFormulas: "",
      videoUrl: "",
      textbookContent: "",
    });

    setIsModalOpen(true);
  };

  const openEditModal = (chapter, event) => {
    event.stopPropagation();

    if (!isAdmin) return;

    setEditingChapter(chapter);

    setFormData({
      chapterNumber: String(chapter.chapterNumber || ""),
      title: chapter.title || "",
      description: chapter.description || "",
      theoryNotes: chapter.theoryNotes || "",
      keyFormulas: chapter.keyFormulas || "",
      videoUrl: chapter.videoUrl || "",
      textbookContent: chapter.textbookContent || "",
    });

    setIsModalOpen(true);
  };

  const handleDelete = async (id, title, event) => {
    event.stopPropagation();

    if (!isAdmin) return;

    const confirmed = window.confirm(
      `Are you sure you want to delete "${title}"? Any quizzes linked to this chapter may also be affected.`
    );

    if (!confirmed) return;

    try {
      await deleteChapter(id);
      toast.success("Chapter deleted successfully.");
    } catch (error) {
      console.error("Delete chapter error:", error);
      toast.error(error?.message || "Unable to delete chapter.");
    }
  };

  const handleSubmit = async (event) => {
    event.preventDefault();

    if (!isAdmin) {
      toast.error("Only administrators can manage chapters.");
      return;
    }

    if (!isValidRoute) {
      toast.error("Invalid class, subject or book.");
      return;
    }

    if (!formData.title.trim()) {
      toast.error("Please provide a chapter title.");
      return;
    }

    const chapterNumber = Number(formData.chapterNumber);

    if (!Number.isInteger(chapterNumber) || chapterNumber < 1) {
      toast.error("Chapter number must be a positive whole number.");
      return;
    }

    const duplicateNumber = subjectChapters.some(
      (chapter) =>
        Number(chapter.chapterNumber) === chapterNumber &&
        normalizeId(chapter.id) !== normalizeId(editingChapter?.id)
    );

    if (duplicateNumber) {
      toast.error("This chapter number is already being used.");
      return;
    }

    const selectedBookId =
      bookId || editingChapter?.bookId || "";

    const payload = {
      classId: String(classId),
      subjectId: String(subjectId),
      chapterNumber,
      title: formData.title.trim(),
      description: formData.description.trim(),
      theoryNotes: formData.theoryNotes.trim(),
      keyFormulas: formData.keyFormulas.trim(),
      videoUrl: formData.videoUrl.trim(),
      textbookContent: formData.textbookContent.trim(),
      ...(selectedBookId ? { bookId: String(selectedBookId) } : {}),
    };

    setIsSubmitting(true);

    try {
      if (editingChapter) {
        await updateChapter(editingChapter.id, payload);
        toast.success("Chapter updated successfully.");
      } else {
        await addChapter(payload);
        toast.success("Chapter added successfully.");
      }

      setIsModalOpen(false);
      setEditingChapter(null);
    } catch (error) {
      console.error("Save chapter error:", error);
      toast.error(error?.message || "Unable to save chapter.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const getChapterQuizCount = (chapterIdValue) =>
    quizzes.filter(
      (quiz) =>
        normalizeId(quiz.chapterId) === normalizeId(chapterIdValue)
    ).length;

  const getChapterPassedCount = (chapterIdValue) => {
    const passedQuizIds = new Set(
      (studentAttempts || [])
        .filter(
          (attempt) =>
            normalizeId(attempt.chapterId) === normalizeId(chapterIdValue) &&
            (!user || attempt.userId === user.uid) &&
            attempt.passed === true &&
            attempt.quizId
        )
        .map((attempt) => normalizeId(attempt.quizId))
    );

    return passedQuizIds.size;
  };

  if (loadingLms) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="text-center space-y-3">
          <div className="w-8 h-8 border-4 border-primary border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-sm text-muted-foreground">
            Loading chapters…
          </p>
        </div>
      </div>
    );
  }

  if (!isValidRoute) {
    return (
      <div className="max-w-3xl mx-auto p-6 text-center space-y-4">
        <BookOpen className="w-12 h-12 mx-auto text-muted-foreground" />

        <h2 className="text-xl font-bold">Content not found</h2>

        <p className="text-sm text-muted-foreground">
          The selected class, subject or book does not exist.
        </p>

        <Button onClick={() => navigate("/classes")}>
          Back to Classes
        </Button>
      </div>
    );
  }

  if (!studentHasAccessToClass) {
    return (
      <div className="max-w-3xl mx-auto p-6 text-center space-y-4">
        <BookOpen className="w-12 h-12 mx-auto text-muted-foreground" />

        <h2 className="text-xl font-bold">Access unavailable</h2>

        <p className="text-sm text-muted-foreground">
          This content is not available for your admitted class.
        </p>

        <Button onClick={() => navigate("/classes")}>
          Back to Classes
        </Button>
      </div>
    );
  }

  const pageTitle = currentBook
    ? `${currentBook.title} Chapters`
    : `${currentSubject.name} Chapters`;

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-5xl mx-auto space-y-6 animate-in fade-in duration-300">
      <nav className="flex items-center gap-1.5 text-xs text-muted-foreground flex-wrap">
        <button
          onClick={() => navigate("/classes")}
          className="hover:text-foreground font-medium transition"
        >
          Classes
        </button>

        <ChevronRight className="w-3.5 h-3.5" />

        <button
          onClick={() => navigate(`/classes/${classId}/subjects`)}
          className="hover:text-foreground font-medium transition"
        >
          {currentClass.name}
        </button>

        <ChevronRight className="w-3.5 h-3.5" />

        <span className="text-foreground font-medium">
          {currentSubject.name}
        </span>

        {currentBook && (
          <>
            <ChevronRight className="w-3.5 h-3.5" />
            <span className="text-foreground font-medium">
              {currentBook.title}
            </span>
          </>
        )}

        <ChevronRight className="w-3.5 h-3.5" />

        <span className="text-primary font-bold">Chapters</span>
      </nav>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border pb-5">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs px-2.5 py-0.5 rounded-full font-medium bg-muted text-muted-foreground">
              {currentClass.name} • {currentSubject.name}
            </span>

            {currentBook && (
              <span className="text-xs px-2.5 py-0.5 rounded-full font-medium bg-primary/10 text-primary">
                {currentBook.title}
              </span>
            )}
          </div>

          <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-foreground mt-2">
            {pageTitle}
          </h1>

          <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
            Study notes, textbook content, videos and self-assessment quizzes.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          {isAdmin && (
            <Button
              onClick={openAddModal}
              className="text-xs h-9 rounded-xl font-bold shadow-sm shadow-primary/20 gap-1.5"
            >
              <Plus className="w-4 h-4" />
              Add Chapter
            </Button>
          )}

          <Button
            variant="outline"
            onClick={() =>
              navigate(
                bookId
                  ? `/classes/${classId}/subjects/${subjectId}/books/${bookId}`
                  : `/classes/${classId}/subjects`
              )
            }
            className="text-xs h-9 rounded-xl font-semibold gap-1.5"
          >
            <ChevronLeft className="w-4 h-4" />
            Back
          </Button>
        </div>
      </div>

      {subjectChapters.length === 0 ? (
        <div className="text-center py-16 px-4 bg-card border border-dashed border-border rounded-2xl space-y-4">
          <BookOpen className="w-12 h-12 text-muted-foreground/60 mx-auto" />

          <div className="max-w-sm mx-auto space-y-1">
            <h3 className="text-base font-bold text-foreground">
              No chapters added yet
            </h3>

            <p className="text-xs text-muted-foreground">
              {isAdmin
                ? `Click Add Chapter to create the first chapter for ${currentSubject.name}.`
                : `No chapters have been published for ${currentSubject.name} yet.`}
            </p>
          </div>

          {isAdmin && (
            <Button
              onClick={openAddModal}
              className="gap-2 text-xs rounded-xl font-bold"
            >
              <Plus className="w-4 h-4" />
              Add First Chapter
            </Button>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex items-center justify-between px-1 text-xs font-bold uppercase tracking-wider text-muted-foreground">
            <span>
              {subjectChapters.length} Chapter
              {subjectChapters.length !== 1 ? "s" : ""}
            </span>

            <span>Study & Assessment</span>
          </div>

          {subjectChapters.map((chapter) => {
            const chapterQuizCount = getChapterQuizCount(chapter.id);
            const passedCount = getChapterPassedCount(chapter.id);

            const isCompleted =
              chapterQuizCount > 0 &&
              passedCount >= chapterQuizCount;

            const bookmarked = isBookmarked
              ? isBookmarked(chapter.id)
              : false;

            const contentPath =
              `/classes/${classId}/subjects/${subjectId}/chapters/${chapter.id}/content`;

            const quizPath =
              `/classes/${classId}/subjects/${subjectId}/chapters/${chapter.id}/quiz`;

            return (
              <div
                key={chapter.id}
                onClick={() => navigate(contentPath)}
                className="group bg-card text-card-foreground border border-border/80 rounded-3xl p-5 sm:p-6 hover:border-primary/50 hover:shadow-lg transition-all duration-200 cursor-pointer flex flex-col sm:flex-row sm:items-center justify-between gap-5"
              >
                <div className="flex items-start sm:items-center gap-4 min-w-0">
                  <div
                    className={`w-12 h-12 rounded-2xl font-black text-sm flex items-center justify-center shrink-0 border ${
                      isCompleted
                        ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30"
                        : "bg-primary/10 text-primary border-primary/20"
                    }`}
                  >
                    {isCompleted ? (
                      <CheckCircle2 className="w-6 h-6" />
                    ) : (
                      chapter.chapterNumber
                    )}
                  </div>

                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="font-bold text-base text-foreground group-hover:text-primary transition-colors">
                        {chapter.title}
                      </h3>

                      {isCompleted && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                          Assessment Passed
                        </span>
                      )}

                      {chapter.videoUrl && (
                        <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-red-500/10 text-red-500 border border-red-500/20 flex items-center gap-0.5">
                          <Video className="w-2.5 h-2.5" />
                          Video
                        </span>
                      )}

                      {chapter.textbookContent && (
                        <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/20 flex items-center gap-0.5">
                          <FileText className="w-2.5 h-2.5" />
                          Notes
                        </span>
                      )}
                    </div>

                    <p className="text-xs text-muted-foreground line-clamp-1">
                      {chapter.description ||
                        `Chapter ${chapter.chapterNumber} — study notes and assessment.`}
                    </p>
                  </div>
                </div>

                <div
                  onClick={(event) => event.stopPropagation()}
                  className="flex items-center justify-between sm:justify-end gap-2.5 shrink-0 pt-3 sm:pt-0 border-t sm:border-t-0 border-border"
                >
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => navigate(contentPath)}
                    className="text-xs h-8 rounded-xl font-semibold gap-1.5"
                  >
                    <BookOpen className="w-3.5 h-3.5 text-primary" />
                    Study
                  </Button>

                  <Button
                    size="sm"
                    onClick={() => navigate(quizPath)}
                    className="text-xs h-8 rounded-xl font-bold gap-1.5 shadow-sm"
                  >
                    <PlayCircle className="w-3.5 h-3.5" />
                    Quiz ({chapterQuizCount})
                  </Button>

                  <button
                    type="button"
                    onClick={() => toggleBookmark?.(chapter.id)}
                    className="p-1.5 text-muted-foreground hover:text-primary rounded-xl transition"
                    title={
                      bookmarked ? "Bookmarked" : "Bookmark chapter"
                    }
                  >
                    {bookmarked ? (
                      <BookmarkCheck className="w-4 h-4 text-primary" />
                    ) : (
                      <Bookmark className="w-4 h-4" />
                    )}
                  </button>

                  {isAdmin && (
                    <div className="flex items-center gap-1">
                      <Button
                        size="icon"
                        variant="ghost"
                        onClick={(event) =>
                          openEditModal(chapter, event)
                        }
                        className="h-8 w-8 text-muted-foreground hover:text-primary rounded-xl"
                        title="Edit Chapter"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </Button>

                      <Button
                        size="icon"
                        variant="ghost"
                        onClick={(event) =>
                          handleDelete(
                            chapter.id,
                            chapter.title,
                            event
                          )
                        }
                        className="h-8 w-8 text-muted-foreground hover:text-destructive rounded-xl"
                        title="Delete Chapter"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {isAdmin && (
        <Dialog
          open={isModalOpen}
          onOpenChange={(open) => {
            if (!isSubmitting) setIsModalOpen(open);
          }}
        >
          <DialogContent className="max-w-lg rounded-3xl p-6 max-h-[92vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle className="text-xl font-black text-foreground">
                {editingChapter ? "Edit Chapter" : "Add Chapter"}
              </DialogTitle>

              <p className="text-xs text-muted-foreground">
                Configure chapter for {currentSubject.name} (
                {currentClass.name}).
              </p>
            </DialogHeader>

            <form onSubmit={handleSubmit} className="space-y-4 pt-2">
              <div className="grid grid-cols-4 gap-3">
                <div className="col-span-1 space-y-1.5">
                  <Label className="text-xs font-bold">Ch #</Label>

                  <Input
                    type="number"
                    min="1"
                    step="1"
                    value={formData.chapterNumber}
                    onChange={(event) =>
                      setFormData((prev) => ({
                        ...prev,
                        chapterNumber: event.target.value,
                      }))
                    }
                    className="text-xs rounded-xl h-9 text-center font-bold"
                    required
                  />
                </div>

                <div className="col-span-3 space-y-1.5">
                  <Label className="text-xs font-bold">
                    Chapter Title *
                  </Label>

                  <Input
                    placeholder="Enter chapter title"
                    value={formData.title}
                    onChange={(event) =>
                      setFormData((prev) => ({
                        ...prev,
                        title: event.target.value,
                      }))
                    }
                    className="text-xs rounded-xl h-9"
                    required
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-bold">
                  Brief Description
                </Label>

                <Textarea
                  placeholder="Overview of topics covered in this chapter..."
                  value={formData.description}
                  onChange={(event) =>
                    setFormData((prev) => ({
                      ...prev,
                      description: event.target.value,
                    }))
                  }
                  className="text-xs rounded-xl min-h-[60px]"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-bold flex items-center gap-1.5">
                  <Video className="w-3.5 h-3.5 text-red-500" />
                  YouTube Video URL (optional)
                </Label>

                <Input
                  placeholder="YouTube URL or video ID"
                  value={formData.videoUrl}
                  onChange={(event) =>
                    setFormData((prev) => ({
                      ...prev,
                      videoUrl: event.target.value,
                    }))
                  }
                  className="text-xs rounded-xl h-9"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-bold flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5 text-primary" />
                  Textbook Content (optional)
                </Label>

                <Textarea
                  placeholder="Enter chapter reading content..."
                  value={formData.textbookContent}
                  onChange={(event) =>
                    setFormData((prev) => ({
                      ...prev,
                      textbookContent: event.target.value,
                    }))
                  }
                  className="text-xs rounded-xl min-h-[80px]"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-bold">
                  Theory Notes & Key Concepts
                </Label>

                <Textarea
                  placeholder="Detailed notes, explanations and definitions..."
                  value={formData.theoryNotes}
                  onChange={(event) =>
                    setFormData((prev) => ({
                      ...prev,
                      theoryNotes: event.target.value,
                    }))
                  }
                  className="text-xs rounded-xl min-h-[80px]"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-bold">
                  Key Formulas & Equations
                </Label>

                <Textarea
                  placeholder={"v = s / t\na = (vf - vi) / t\nF = ma"}
                  value={formData.keyFormulas}
                  onChange={(event) =>
                    setFormData((prev) => ({
                      ...prev,
                      keyFormulas: event.target.value,
                    }))
                  }
                  className="text-xs rounded-xl min-h-[60px] font-mono"
                />
              </div>

              <DialogFooter className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  disabled={isSubmitting}
                  onClick={() => setIsModalOpen(false)}
                  className="rounded-xl text-xs"
                >
                  Cancel
                </Button>

                <Button
                  type="submit"
                  disabled={isSubmitting}
                  className="rounded-xl text-xs font-bold"
                >
                  {isSubmitting
                    ? "Saving..."
                    : editingChapter
                      ? "Update Chapter"
                      : "Add Chapter"}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
