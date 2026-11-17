import React, {
  useState,
  useMemo,
  useEffect,
  useCallback,
} from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useLms } from "@/context/LmsContext";
import { useAuth } from "@/context/AuthContext";
import {
  ChevronLeft,
  ChevronRight,
  BookOpen,
  HelpCircle,
  PlayCircle,
  Bookmark,
  BookmarkCheck,
  CheckCircle2,
  Sparkles,
  Pencil,
  Atom,
  ArrowRight,
  Video,
  FileText,
  StickyNote,
  Save,
  RotateCcw,
  Maximize2,
  Minimize2,
  ExternalLink,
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

const PANELS = {
  VIDEO: "video",
  TEXTBOOK: "textbook",
  NOTES: "notes",
};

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

function extractYouTubeId(urlOrId) {
  if (!urlOrId) return null;

  const value = String(urlOrId).trim();

  if (/^[a-zA-Z0-9_-]{11}$/.test(value)) {
    return value;
  }

  const match = value.match(
    /(?:youtu\.be\/|youtube\.com\/(?:embed\/|v\/|watch\?v=|watch\?.+&v=)|youtube-nocookie\.com\/embed\/)([a-zA-Z0-9_-]{11})/
  );

  return match?.[1] || null;
}

function getSafeExternalUrl(value) {
  if (!value) return "";

  try {
    const url = new URL(String(value).trim());

    if (url.protocol === "https:" || url.protocol === "http:") {
      return url.href;
    }

    return "";
  } catch {
    return "";
  }
}

export default function ChapterContentPage() {
  const { classId, subjectId, bookId, chapterId } = useParams();
  const navigate = useNavigate();

  const {
    classes = [],
    subjects = [],
    books = [],
    chapters = [],
    quizzes = [],
    studentAttempts = [],
    loadingLms = false,
    updateChapter,
    toggleBookmark,
    isBookmarked,
  } = useLms();

  const { user, userProfile, isAdmin } = useAuth();

  const studentClassId = normalizeId(
    userProfile?.classId || userProfile?.admissionClassId
  );

  const studentBoardId = normalizeId(
    userProfile?.boardId || userProfile?.admissionBoardId
  );

  const studentGroupId = normalizeId(getStudentGroup(userProfile));
  const studentMedium = normalizeId(getStudentMedium(userProfile));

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

  const currentChapter = useMemo(
    () =>
      chapters.find(
        (item) =>
          normalizeId(item.id) === normalizeId(chapterId) &&
          normalizeId(item.classId) === normalizeId(classId) &&
          normalizeId(item.subjectId) === normalizeId(subjectId) &&
          (!bookId ||
            normalizeId(item.bookId) === normalizeId(bookId))
      ) || null,
    [chapters, chapterId, classId, subjectId, bookId]
  );

  const hasValidRoute = Boolean(
    currentClass &&
      currentSubject &&
      currentChapter &&
      (!bookId || currentBook)
  );

  const hasClassAccess =
    isAdmin ||
    Boolean(
      studentClassId &&
        studentClassId === normalizeId(classId)
    );

  const matchesStudentOptions = useCallback(
    (item) => {
      if (isAdmin) return true;
      if (!item) return false;

      const parentBook = item.bookId
        ? books.find(
            (book) =>
              normalizeId(book.id) === normalizeId(item.bookId) &&
              normalizeId(book.classId) === normalizeId(classId) &&
              normalizeId(book.subjectId) === normalizeId(subjectId)
          )
        : null;

      const boardId = normalizeId(
        item.boardId ||
          parentBook?.boardId ||
          currentSubject?.boardId ||
          currentClass?.boardId
      );

      const groupId = normalizeId(
        item.groupId ||
          parentBook?.groupId ||
          currentSubject?.groupId
      );

      const medium = normalizeId(
        item.medium ||
          parentBook?.medium ||
          currentSubject?.medium
      );

      // Board required by content but missing from student admission.
      if (boardId && !studentBoardId) return false;

      if (
        boardId &&
        studentBoardId &&
        boardId !== studentBoardId
      ) {
        return false;
      }

      // Group-specific content must not be shown if admission group is missing.
      if (groupId && groupId !== "all") {
        if (!studentGroupId || groupId !== studentGroupId) {
          return false;
        }
      }

      // Medium-specific content must not be shown if admission medium is missing.
      if (medium && medium !== "all") {
        if (!studentMedium || medium !== studentMedium) {
          return false;
        }
      }

      return true;
    },
    [
      isAdmin,
      books,
      classId,
      subjectId,
      currentSubject,
      currentClass,
      studentBoardId,
      studentGroupId,
      studentMedium,
    ]
  );

  const hasContentAccess =
    hasValidRoute &&
    hasClassAccess &&
    matchesStudentOptions(currentChapter) &&
    (!currentBook || matchesStudentOptions(currentBook));

  useEffect(() => {
    if (loadingLms || isAdmin || !userProfile) return;

    if (!hasClassAccess) {
      toast.error(
        "Access restricted: You can only view your enrolled class."
      );

      navigate(
        studentClassId
          ? `/classes/${studentClassId}/subjects`
          : "/classes",
        { replace: true }
      );
    }
  }, [
    loadingLms,
    isAdmin,
    userProfile,
    hasClassAccess,
    studentClassId,
    navigate,
  ]);

  const siblingChapters = useMemo(() => {
    if (!currentChapter) return [];

    return chapters
      .filter((chapter) => {
        const sameClass =
          normalizeId(chapter.classId) === normalizeId(classId);

        const sameSubject =
          normalizeId(chapter.subjectId) === normalizeId(subjectId);

        if (!sameClass || !sameSubject) return false;

        if (bookId) {
          return (
            normalizeId(chapter.bookId) === normalizeId(bookId)
          );
        }

        return (
          normalizeId(chapter.bookId) ===
          normalizeId(currentChapter.bookId)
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
    classId,
    subjectId,
    bookId,
    currentChapter,
    matchesStudentOptions,
  ]);

  const currentIndex = useMemo(
    () =>
      siblingChapters.findIndex(
        (chapter) =>
          normalizeId(chapter.id) === normalizeId(chapterId)
      ),
    [siblingChapters, chapterId]
  );

  const prevChapter =
    currentIndex > 0
      ? siblingChapters[currentIndex - 1]
      : null;

  const nextChapter =
    currentIndex >= 0 &&
    currentIndex < siblingChapters.length - 1
      ? siblingChapters[currentIndex + 1]
      : null;

  const navigateToChapter = useCallback(
    (chapter) => {
      if (!chapter) return;

      const path = bookId
        ? `/classes/${classId}/subjects/${subjectId}/books/${bookId}/chapters/${chapter.id}/content`
        : `/classes/${classId}/subjects/${subjectId}/chapters/${chapter.id}/content`;

      navigate(path);
    },
    [navigate, classId, subjectId, bookId]
  );

  const chapterQuizzes = useMemo(
    () =>
      quizzes.filter(
        (quiz) =>
          normalizeId(quiz.classId) === normalizeId(classId) &&
          normalizeId(quiz.chapterId) === normalizeId(chapterId)
      ),
    [quizzes, classId, chapterId]
  );

  const videoId = useMemo(
    () => extractYouTubeId(currentChapter?.videoUrl),
    [currentChapter?.videoUrl]
  );

  const resourceUrl = useMemo(
    () => getSafeExternalUrl(currentChapter?.resourceLink),
    [currentChapter?.resourceLink]
  );

  const [activePanel, setActivePanel] = useState(PANELS.VIDEO);
  const [expandedPanel, setExpandedPanel] = useState(null);
  const [notesTab, setNotesTab] = useState("curriculum");

  const notesKey = `chapter_notes_${user?.uid || "guest"}_${chapterId}`;

  const [personalNotes, setPersonalNotes] = useState("");
  const [notesDirty, setNotesDirty] = useState(false);

  useEffect(() => {
    try {
      setPersonalNotes(localStorage.getItem(notesKey) || "");
      setNotesDirty(false);
    } catch {
      setPersonalNotes("");
      setNotesDirty(false);
    }
  }, [notesKey]);

  const saveNotes = useCallback(() => {
    try {
      localStorage.setItem(notesKey, personalNotes);
      setNotesDirty(false);
      toast.success("Notes saved!", { duration: 1500 });
    } catch (error) {
      console.error("Save notes error:", error);
      toast.error("Could not save notes.");
    }
  }, [notesKey, personalNotes]);

  const clearNotes = useCallback(() => {
    if (!window.confirm("Clear all your notes for this chapter?")) {
      return;
    }

    try {
      localStorage.removeItem(notesKey);
      setPersonalNotes("");
      setNotesDirty(false);
      toast.success("Notes cleared.");
    } catch (error) {
      console.error("Clear notes error:", error);
      toast.error("Could not clear notes.");
    }
  }, [notesKey]);

  const [isEditModalOpen, setIsEditModalOpen] = useState(false);

  const [formData, setFormData] = useState({
    title: "",
    description: "",
    theoryNotes: "",
    keyFormulas: "",
    learningObjectives: "",
    resourceLink: "",
    videoUrl: "",
    textbookContent: "",
  });

  const [isSubmitting, setIsSubmitting] = useState(false);

  const openEditModal = () => {
    if (!currentChapter || !isAdmin) return;

    setFormData({
      title: currentChapter.title || "",
      description: currentChapter.description || "",
      theoryNotes: currentChapter.theoryNotes || "",
      keyFormulas: currentChapter.keyFormulas || "",
      learningObjectives: Array.isArray(
        currentChapter.learningObjectives
      )
        ? currentChapter.learningObjectives.join("\n")
        : "",
      resourceLink: currentChapter.resourceLink || "",
      videoUrl: currentChapter.videoUrl || "",
      textbookContent: currentChapter.textbookContent || "",
    });

    setIsEditModalOpen(true);
  };

  const handleSaveContent = async (event) => {
    event.preventDefault();

    if (!isAdmin || !currentChapter || !updateChapter) return;

    if (!formData.title.trim()) {
      toast.error("Chapter title is required.");
      return;
    }

    if (formData.resourceLink.trim()) {
      const safeUrl = getSafeExternalUrl(formData.resourceLink);

      if (!safeUrl) {
        toast.error("Please enter a valid HTTP or HTTPS resource link.");
        return;
      }
    }

    if (
      formData.videoUrl.trim() &&
      !extractYouTubeId(formData.videoUrl)
    ) {
      toast.error("Please enter a valid YouTube URL or video ID.");
      return;
    }

    setIsSubmitting(true);

    try {
      const objectivesArray = formData.learningObjectives
        .split("\n")
        .map((value) => value.trim())
        .filter(Boolean);

      await updateChapter(currentChapter.id, {
        ...currentChapter,
        classId: String(currentChapter.classId || classId),
        subjectId: String(currentChapter.subjectId || subjectId),
        bookId: String(currentChapter.bookId || bookId || ""),
        boardId: currentChapter.boardId || currentBook?.boardId || currentSubject?.boardId || currentClass?.boardId || "",
        groupId: currentChapter.groupId || currentBook?.groupId || currentSubject?.groupId || "",
        medium: currentChapter.medium || currentBook?.medium || currentSubject?.medium || "",
        title: formData.title.trim(),
        description: formData.description.trim(),
        theoryNotes: formData.theoryNotes.trim(),
        keyFormulas: formData.keyFormulas.trim(),
        learningObjectives: objectivesArray,
        resourceLink: formData.resourceLink.trim(),
        videoUrl: formData.videoUrl.trim(),
        textbookContent: formData.textbookContent.trim(),
      });

      setIsEditModalOpen(false);
      toast.success("Chapter content updated.");
    } catch (error) {
      console.error("Update chapter error:", error);
      toast.error("Unable to update chapter content.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const bookmarked = currentChapter && isBookmarked
    ? Boolean(isBookmarked(currentChapter.id))
    : false;

  const handleToggleBookmark = () => {
    if (!currentChapter || !toggleBookmark) {
      toast.error("Bookmark feature is unavailable.");
      return;
    }

    toggleBookmark(currentChapter.id);
  };

  const toggleExpand = (panel) => {
    setExpandedPanel((previous) =>
      previous === panel ? null : panel
    );
  };

  const renderVideoPanel = () => {
    const isExpanded = expandedPanel === PANELS.VIDEO;

    return (
      <div
        className={`flex flex-col bg-card border border-border/80 rounded-2xl overflow-hidden transition-all duration-300 ${
          isExpanded ? "col-span-3" : ""
        }`}
      >
        <div className="flex items-center justify-between px-4 py-2.5 border-b border-border/60 bg-muted/30">
          <div className="flex items-center gap-2 text-xs font-bold text-foreground">
            <Video className="w-3.5 h-3.5 text-red-500" />
            Video Lecture
          </div>

          <button
            onClick={() => toggleExpand(PANELS.VIDEO)}
            className="p-1 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition"
            title={isExpanded ? "Collapse" : "Expand"}
          >
            {isExpanded ? (
              <Minimize2 className="w-3.5 h-3.5" />
            ) : (
              <Maximize2 className="w-3.5 h-3.5" />
            )}
          </button>
        </div>

        <div className="flex-1 bg-black/90">
          {videoId ? (
            <div
              className="relative w-full"
              style={{ paddingTop: "56.25%" }}
            >
              <iframe
                className="absolute inset-0 w-full h-full"
                src={`https://www.youtube-nocookie.com/embed/${videoId}?rel=0&modestbranding=1`}
                title={currentChapter?.title || "Chapter Video"}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
              />
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center min-h-[220px] gap-3 text-center p-6 bg-card">
              <div className="w-12 h-12 rounded-2xl bg-red-500/10 text-red-500 flex items-center justify-center">
                <Video className="w-6 h-6" />
              </div>

              <div>
                <p className="text-xs font-bold text-foreground">
                  No Video Lecture Linked
                </p>
                <p className="text-[11px] text-muted-foreground mt-1 max-w-xs">
                  {isAdmin
                    ? "Use Edit Content to attach a YouTube video."
                    : "A video lecture has not been attached yet."}
                </p>
              </div>
            </div>
          )}
        </div>

        {currentChapter?.learningObjectives?.length > 0 && (
          <div className="p-4 border-t border-border/60 space-y-2">
            <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
              Student Learning Outcomes
            </p>

            <ul className="space-y-1.5">
              {currentChapter.learningObjectives.map(
                (objective, index) => (
                  <li
                    key={index}
                    className="flex items-start gap-2 text-xs text-foreground/80 leading-relaxed"
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0 mt-1.5" />
                    <span>{objective}</span>
                  </li>
                )
              )}
            </ul>
          </div>
        )}
      </div>
    );
  };

  const renderTextbookPanel = () => {
    const isExpanded = expandedPanel === PANELS.TEXTBOOK;

    return (
      <div
        className={`flex flex-col bg-card border border-border/80 rounded-2xl overflow-hidden transition-all duration-300 ${
          isExpanded ? "col-span-3" : ""
        }`}
      >
        <div className="flex items-center justify-between px-4 py-2.5 border-b border-border/60 bg-muted/30">
          <div className="flex items-center gap-2 text-xs font-bold text-foreground">
            <BookOpen className="w-3.5 h-3.5 text-primary" />
            Textbook Reading
          </div>

          <button
            onClick={() => toggleExpand(PANELS.TEXTBOOK)}
            className="p-1 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition"
            title={isExpanded ? "Collapse" : "Expand"}
          >
            {isExpanded ? (
              <Minimize2 className="w-3.5 h-3.5" />
            ) : (
              <Maximize2 className="w-3.5 h-3.5" />
            )}
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4 max-h-[520px]">
          {currentChapter?.textbookContent ? (
            <div className="prose prose-sm dark:prose-invert max-w-none text-xs sm:text-sm text-foreground/90 leading-relaxed whitespace-pre-line">
              {currentChapter.textbookContent}
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center min-h-[220px] text-center p-6 space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-primary/10 text-primary flex items-center justify-center">
                <BookOpen className="w-6 h-6" />
              </div>

              <div>
                <p className="text-xs font-bold text-foreground">
                  No Textbook Content Added
                </p>
                <p className="text-[11px] text-muted-foreground mt-1 max-w-xs">
                  {isAdmin
                    ? "Use Edit Content to add textbook reading material."
                    : "Textbook reading material has not been added yet."}
                </p>
              </div>
            </div>
          )}

          {resourceUrl && (
            <a
              href={resourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 text-xs font-semibold text-primary hover:underline border border-primary/20 bg-primary/5 rounded-xl px-3 py-2"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              Open Additional Study Resource
            </a>
          )}
        </div>
      </div>
    );
  };

  const renderNotesPanel = () => {
    const isExpanded = expandedPanel === PANELS.NOTES;

    const hasTheory = Boolean(
      currentChapter?.theoryNotes?.trim()
    );

    const hasFormulas = Boolean(
      currentChapter?.keyFormulas?.trim()
    );

    const hasCurriculumNotes = hasTheory || hasFormulas;

    return (
      <div
        className={`flex flex-col bg-card border border-border/80 rounded-2xl overflow-hidden transition-all duration-300 ${
          isExpanded ? "col-span-3" : ""
        }`}
      >
        <div className="flex items-center justify-between px-4 py-2 border-b border-border/60 bg-muted/30">
          <div className="flex items-center gap-1 bg-muted/60 p-0.5 rounded-lg border border-border/40">
            <button
              onClick={() => setNotesTab("curriculum")}
              className={`px-2.5 py-1 text-[11px] font-bold rounded-md transition ${
                notesTab === "curriculum"
                  ? "bg-card text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              Teacher Notes
            </button>

            <button
              onClick={() => setNotesTab("personal")}
              className={`px-2.5 py-1 text-[11px] font-bold rounded-md transition flex items-center gap-1 ${
                notesTab === "personal"
                  ? "bg-card text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              My Notes
              {notesDirty && (
                <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
              )}
            </button>
          </div>

          <div className="flex items-center gap-1">
            {notesTab === "personal" && (
              <>
                <button
                  onClick={clearNotes}
                  className="p-1 rounded-lg text-muted-foreground hover:text-destructive hover:bg-muted transition"
                  title="Clear personal notes"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>

                <button
                  onClick={saveNotes}
                  className="p-1 rounded-lg text-muted-foreground hover:text-emerald-500 hover:bg-muted transition"
                  title="Save personal notes"
                >
                  <Save className="w-3.5 h-3.5" />
                </button>
              </>
            )}

            <button
              onClick={() => toggleExpand(PANELS.NOTES)}
              className="p-1 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition"
              title={isExpanded ? "Collapse" : "Expand"}
            >
              {isExpanded ? (
                <Minimize2 className="w-3.5 h-3.5" />
              ) : (
                <Maximize2 className="w-3.5 h-3.5" />
              )}
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4 max-h-[520px]">
          {notesTab === "curriculum" ? (
            hasCurriculumNotes ? (
              <div className="space-y-4">
                {hasTheory && (
                  <div className="space-y-2">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                      <Sparkles className="w-3 h-3 text-primary" />
                      Theory & Key Concepts
                    </p>

                    <div className="prose prose-sm dark:prose-invert max-w-none text-xs text-foreground/90 leading-relaxed whitespace-pre-line bg-muted/20 p-3.5 rounded-xl border border-border/50">
                      {currentChapter.theoryNotes}
                    </div>
                  </div>
                )}

                {hasFormulas && (
                  <div className="space-y-2">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                      <Atom className="w-3 h-3 text-amber-500" />
                      Key Formulas & Equations
                    </p>

                    <div className="p-3.5 rounded-xl bg-muted/40 border border-border/60 font-mono text-xs text-foreground whitespace-pre-line leading-loose">
                      {currentChapter.keyFormulas}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center min-h-[220px] text-center p-6 space-y-3">
                <div className="w-12 h-12 rounded-2xl bg-amber-500/10 text-amber-500 flex items-center justify-center">
                  <StickyNote className="w-6 h-6" />
                </div>

                <div>
                  <p className="text-xs font-bold text-foreground">
                    No Notes or Formulas Uploaded
                  </p>
                  <p className="text-[11px] text-muted-foreground mt-1 max-w-xs">
                    {isAdmin
                      ? "Use Edit Content to add teacher notes and formulas."
                      : "Teacher notes and formulas have not been uploaded yet."}
                  </p>
                </div>
              </div>
            )
          ) : (
            <div className="flex-1 flex flex-col h-full min-h-[260px]">
              <textarea
                className="flex-1 w-full resize-none bg-transparent text-xs text-foreground placeholder:text-muted-foreground/50 focus:outline-none leading-relaxed min-h-[220px]"
                placeholder={`Take your personal study notes for "${currentChapter?.title || "this chapter"}"...`}
                value={personalNotes}
                onChange={(event) => {
                  setPersonalNotes(event.target.value);
                  setNotesDirty(true);
                }}
              />

              <div className="pt-3 border-t border-border/60 flex items-center justify-between">
                <span className="text-[10px] text-muted-foreground/60">
                  Saved locally on this device
                </span>

                <Button
                  size="sm"
                  variant={notesDirty ? "default" : "outline"}
                  onClick={saveNotes}
                  className="h-7 text-[10px] rounded-lg gap-1"
                >
                  <Save className="w-3 h-3" />
                  {notesDirty ? "Save Now" : "Saved"}
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  };

  if (loadingLms) {
    return (
      <div className="p-8 text-center text-sm text-muted-foreground">
        Loading chapter content...
      </div>
    );
  }

  if (!currentClass || !currentSubject) {
    return (
      <div className="p-8 text-center space-y-4">
        <h2 className="text-xl font-bold text-foreground">
          Content Not Found
        </h2>
        <p className="text-xs text-muted-foreground">
          The requested curriculum section could not be loaded.
        </p>
        <Button
          onClick={() => navigate("/classes")}
          variant="outline"
          className="rounded-xl text-xs"
        >
          Return to Classes
        </Button>
      </div>
    );
  }

  if (!hasClassAccess) {
    return (
      <div className="p-8 text-center space-y-4">
        <h2 className="text-xl font-bold text-foreground">
          Access Unavailable
        </h2>
        <p className="text-xs text-muted-foreground">
          Your enrolled class does not match this content.
        </p>
        <Button
          onClick={() =>
            navigate(
              studentClassId
                ? `/classes/${studentClassId}/subjects`
                : "/classes"
            )
          }
          variant="outline"
          className="rounded-xl text-xs"
        >
          Return
        </Button>
      </div>
    );
  }

  if (!hasContentAccess) {
    return (
      <div className="p-8 text-center space-y-4">
        <BookOpen className="w-12 h-12 text-muted-foreground/40 mx-auto" />
        <h2 className="text-xl font-bold text-foreground">
          Chapter Not Found
        </h2>
        <p className="text-xs text-muted-foreground">
          This chapter does not belong to the selected class, subject or book, or is not available for your admission profile.
        </p>
        <Button
          onClick={() =>
            navigate(
              bookId
                ? `/classes/${classId}/subjects/${subjectId}/books/${bookId}/chapters`
                : `/classes/${classId}/subjects/${subjectId}/chapters`
            )
          }
          variant="outline"
          className="rounded-xl text-xs gap-1.5"
        >
          <ChevronLeft className="w-4 h-4" />
          Back to Chapters
        </Button>
      </div>
    );
  }

  const quizPath =
    `/classes/${classId}/subjects/${subjectId}/chapters/${chapterId}/quiz`;

  return (
    <div className="p-4 sm:p-6 max-w-[1400px] mx-auto space-y-5 animate-in fade-in duration-300">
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

        <button
          onClick={() =>
            navigate(
              `/classes/${classId}/subjects/${subjectId}/chapters`
            )
          }
          className="hover:text-foreground font-medium transition"
        >
          {currentSubject.name}
        </button>

        {bookId && (
          <>
            <ChevronRight className="w-3.5 h-3.5" />
            <button
              onClick={() =>
                navigate(
                  `/classes/${classId}/subjects/${subjectId}/books/${bookId}/chapters`
                )
              }
              className="hover:text-foreground font-medium transition"
            >
              {currentBook?.title || "Book"}
            </button>
          </>
        )}

        <ChevronRight className="w-3.5 h-3.5" />

        <span className="text-primary font-bold line-clamp-1 max-w-[160px]">
          Ch {currentChapter.chapterNumber}: {currentChapter.title}
        </span>
      </nav>

      <div className="relative overflow-hidden rounded-2xl bg-card border border-border/80 p-5 sm:p-6 shadow-sm">
        <div className="absolute top-0 right-0 -mt-8 -mr-8 w-48 h-48 bg-primary/8 rounded-full blur-3xl pointer-events-none" />

        <div className="relative z-10 flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="space-y-2 flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs px-2.5 py-0.5 rounded-full font-bold bg-primary/10 text-primary border border-primary/20">
                Chapter {currentChapter.chapterNumber}
              </span>

              <span className="text-xs px-2.5 py-0.5 rounded-full font-medium bg-muted text-muted-foreground">
                {currentSubject.name} • {currentClass.name}
              </span>

              {videoId && (
                <span className="text-xs px-2 py-0.5 rounded-full font-medium bg-red-500/10 text-red-500 border border-red-500/20 flex items-center gap-1">
                  <Video className="w-3 h-3" />
                  Video
                </span>
              )}
            </div>

            <h1 className="text-xl sm:text-2xl font-black tracking-tight text-foreground line-clamp-2">
              {currentChapter.title}
            </h1>

            {currentChapter.description && (
              <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
                {currentChapter.description}
              </p>
            )}

            <div className="flex items-center gap-2 pt-1 flex-wrap">
              <Button
                onClick={() => navigate(quizPath)}
                className="text-xs h-8 rounded-xl font-bold shadow-sm shadow-primary/20 gap-1.5"
                size="sm"
              >
                <PlayCircle className="w-3.5 h-3.5" />
                Start Assessment Quiz
                {chapterQuizzes.length > 0
                  ? ` (${chapterQuizzes.length})`
                  : ""}
              </Button>

              <Button
                variant="outline"
                size="sm"
                onClick={handleToggleBookmark}
                className="text-xs h-8 rounded-xl font-semibold gap-1.5"
              >
                {bookmarked ? (
                  <>
                    <BookmarkCheck className="w-3.5 h-3.5 text-primary" />
                    Bookmarked
                  </>
                ) : (
                  <>
                    <Bookmark className="w-3.5 h-3.5" />
                    Bookmark
                  </>
                )}
              </Button>

              {isAdmin && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={openEditModal}
                  className="text-xs h-8 rounded-xl font-semibold gap-1.5"
                >
                  <Pencil className="w-3 h-3 text-primary" />
                  Edit Content
                </Button>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Button
              variant="outline"
              size="sm"
              disabled={!prevChapter}
              onClick={() => navigateToChapter(prevChapter)}
              className="text-xs h-8 rounded-xl gap-1 font-semibold"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              {prevChapter
                ? `Ch ${prevChapter.chapterNumber}`
                : "First"}
            </Button>

            <span className="text-xs text-muted-foreground font-medium">
              {currentIndex >= 0 ? currentIndex + 1 : 0} /{" "}
              {siblingChapters.length}
            </span>

            <Button
              variant="outline"
              size="sm"
              disabled={!nextChapter}
              onClick={() => navigateToChapter(nextChapter)}
              className="text-xs h-8 rounded-xl gap-1 font-semibold"
            >
              {nextChapter
                ? `Ch ${nextChapter.chapterNumber}`
                : "Last"}
              <ChevronRight className="w-3.5 h-3.5" />
            </Button>
          </div>
        </div>
      </div>

      <div className="flex sm:hidden items-center gap-1 bg-muted/50 border border-border/60 rounded-xl p-1">
        {[
          { id: PANELS.VIDEO, label: "Video", Icon: Video },
          { id: PANELS.TEXTBOOK, label: "Textbook", Icon: BookOpen },
          { id: PANELS.NOTES, label: "My Notes", Icon: StickyNote },
        ].map(({ id, label, Icon }) => (
          <button
            key={id}
            onClick={() => setActivePanel(id)}
            className={`flex-1 flex items-center justify-center gap-1.5 text-xs font-bold py-2 px-3 rounded-lg transition-all ${
              activePanel === id
                ? "bg-card text-foreground shadow-sm border border-border/60"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <Icon className="w-3.5 h-3.5" />
            {label}
          </button>
        ))}
      </div>

      <div
        className="hidden sm:grid grid-cols-3 gap-4"
        style={{ minHeight: "460px" }}
      >
        {(!expandedPanel || expandedPanel === PANELS.VIDEO) &&
          renderVideoPanel()}

        {(!expandedPanel || expandedPanel === PANELS.TEXTBOOK) &&
          renderTextbookPanel()}

        {(!expandedPanel || expandedPanel === PANELS.NOTES) &&
          renderNotesPanel()}
      </div>

      <div className="sm:hidden">
        {activePanel === PANELS.VIDEO && renderVideoPanel()}
        {activePanel === PANELS.TEXTBOOK && renderTextbookPanel()}
        {activePanel === PANELS.NOTES && renderNotesPanel()}
      </div>

      <div className="p-5 rounded-2xl bg-gradient-to-br from-primary/5 via-card to-card border border-border/80 shadow-sm space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-foreground flex items-center gap-2">
              <HelpCircle className="w-4 h-4 text-primary" />
              Chapter Assessment
            </h2>

            <p className="text-xs text-muted-foreground">
              Test your understanding of this chapter.
            </p>
          </div>

          <Button
            size="sm"
            onClick={() => navigate(quizPath)}
            className="text-xs font-bold rounded-xl gap-1.5 shadow-sm"
            disabled={chapterQuizzes.length === 0}
          >
            <PlayCircle className="w-3.5 h-3.5" />
            Start Test
          </Button>
        </div>

        {chapterQuizzes.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {chapterQuizzes.map((quiz) => {
              const attempt = (studentAttempts || []).find(
                (item) =>
                  normalizeId(item.quizId) === normalizeId(quiz.id) &&
                  (!user || item.userId === user.uid)
              );

              return (
                <div
                  key={quiz.id}
                  onClick={() => navigate(quizPath)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      navigate(quizPath);
                    }
                  }}
                  className="p-4 rounded-xl bg-card border border-border hover:border-primary/50 cursor-pointer transition flex items-center justify-between shadow-xs gap-3"
                >
                  <div className="space-y-0.5 min-w-0">
                    <h4 className="text-xs font-bold text-foreground">
                      {quiz.title}
                    </h4>

                    <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
                      <span>
                        {quiz.questions?.length || 5} Questions
                      </span>
                      <span>•</span>
                      <span>
                        {quiz.timeLimitMinutes || 15} Mins
                      </span>
                    </div>
                  </div>

                  {attempt ? (
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 ${
                        attempt.passed
                          ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                          : "bg-destructive/10 text-destructive"
                      }`}
                    >
                      {attempt.percentage}% (
                      {attempt.passed ? "Passed" : "Failed"})
                    </span>
                  ) : (
                    <span className="text-xs font-bold text-primary flex items-center gap-1 shrink-0">
                      Start
                      <ArrowRight className="w-3 h-3" />
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="p-4 rounded-xl bg-muted/40 border border-border/60 text-xs text-muted-foreground">
            No quiz published for this chapter yet.
          </div>
        )}
      </div>

      <div className="flex items-center justify-between gap-3 border-t border-border/60 pt-5">
        <div className="flex-1">
          {prevChapter ? (
            <button
              onClick={() => navigateToChapter(prevChapter)}
              className="group flex items-center gap-3 p-3 rounded-xl border border-border/60 hover:border-primary/40 hover:bg-primary/5 transition-all w-full sm:w-auto text-left"
            >
              <ChevronLeft className="w-5 h-5 text-muted-foreground group-hover:text-primary shrink-0" />

              <div>
                <p className="text-[10px] text-muted-foreground font-medium uppercase tracking-wider">
                  Previous Chapter
                </p>
                <p className="text-xs font-bold text-foreground group-hover:text-primary transition line-clamp-1">
                  Ch {prevChapter.chapterNumber}: {prevChapter.title}
                </p>
              </div>
            </button>
          ) : (
            <div />
          )}
        </div>

        <div className="flex-1 flex justify-end">
          {nextChapter ? (
            <button
              onClick={() => navigateToChapter(nextChapter)}
              className="group flex items-center gap-3 p-3 rounded-xl border border-border/60 hover:border-primary/40 hover:bg-primary/5 transition-all w-full sm:w-auto text-right justify-end"
            >
              <div>
                <p className="text-[10px] text-muted-foreground font-medium uppercase tracking-wider">
                  Next Chapter
                </p>
                <p className="text-xs font-bold text-foreground group-hover:text-primary transition line-clamp-1">
                  Ch {nextChapter.chapterNumber}: {nextChapter.title}
                </p>
              </div>

              <ChevronRight className="w-5 h-5 text-muted-foreground group-hover:text-primary shrink-0" />
            </button>
          ) : (
            <div />
          )}
        </div>
      </div>

      {isAdmin && (
        <Dialog
          open={isEditModalOpen}
          onOpenChange={(open) => {
            if (!isSubmitting) setIsEditModalOpen(open);
          }}
        >
          <DialogContent className="max-w-2xl max-h-[92vh] overflow-y-auto rounded-3xl p-6">
            <DialogHeader>
              <DialogTitle className="text-xl font-black text-foreground">
                Edit Chapter Content
              </DialogTitle>

              <p className="text-xs text-muted-foreground">
                Update content for Chapter{" "}
                {currentChapter.chapterNumber}.
              </p>
            </DialogHeader>

            <form
              onSubmit={handleSaveContent}
              className="space-y-4 pt-2"
            >
              <div className="space-y-1.5">
                <Label className="text-xs font-bold">
                  Chapter Title
                </Label>

                <Input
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

              <div className="space-y-1.5">
                <Label className="text-xs font-bold">
                  Brief Description
                </Label>

                <Input
                  value={formData.description}
                  onChange={(event) =>
                    setFormData((prev) => ({
                      ...prev,
                      description: event.target.value,
                    }))
                  }
                  className="text-xs rounded-xl h-9"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-bold flex items-center gap-1.5">
                  <Video className="w-3.5 h-3.5 text-red-500" />
                  YouTube Video URL
                </Label>

                <Input
                  placeholder="YouTube URL or 11-character video ID"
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
                  <ExternalLink className="w-3.5 h-3.5 text-primary" />
                  Additional Resource Link
                </Label>

                <Input
                  type="url"
                  placeholder="https://example.com/resource"
                  value={formData.resourceLink}
                  onChange={(event) =>
                    setFormData((prev) => ({
                      ...prev,
                      resourceLink: event.target.value,
                    }))
                  }
                  className="text-xs rounded-xl h-9"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-bold flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5 text-primary" />
                  Textbook Content
                </Label>

                <Textarea
                  value={formData.textbookContent}
                  onChange={(event) =>
                    setFormData((prev) => ({
                      ...prev,
                      textbookContent: event.target.value,
                    }))
                  }
                  className="text-xs rounded-xl min-h-[120px]"
                  placeholder="Enter textbook reading content..."
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-bold">
                  Learning Objectives (one per line)
                </Label>

                <Textarea
                  value={formData.learningObjectives}
                  onChange={(event) =>
                    setFormData((prev) => ({
                      ...prev,
                      learningObjectives: event.target.value,
                    }))
                  }
                  className="text-xs rounded-xl min-h-[80px]"
                  placeholder={"Understand basic principles...\nSolve numerical problems..."}
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-bold">
                  Theory Notes & Key Concepts
                </Label>

                <Textarea
                  value={formData.theoryNotes}
                  onChange={(event) =>
                    setFormData((prev) => ({
                      ...prev,
                      theoryNotes: event.target.value,
                    }))
                  }
                  className="text-xs rounded-xl min-h-[120px]"
                  placeholder="Detailed theoretical notes and explanations..."
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-bold">
                  Key Formulas & Equations
                </Label>

                <Textarea
                  value={formData.keyFormulas}
                  onChange={(event) =>
                    setFormData((prev) => ({
                      ...prev,
                      keyFormulas: event.target.value,
                    }))
                  }
                  className="text-xs rounded-xl min-h-[70px] font-mono"
                  placeholder={"v = s / t\na = (vf - vi) / t\nF = ma"}
                />
              </div>

              <DialogFooter className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  disabled={isSubmitting}
                  onClick={() => setIsEditModalOpen(false)}
                  className="rounded-xl text-xs"
                >
                  Cancel
                </Button>

                <Button
                  type="submit"
                  disabled={isSubmitting}
                  className="rounded-xl text-xs font-bold"
                >
                  {isSubmitting ? "Saving..." : "Save Content"}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}