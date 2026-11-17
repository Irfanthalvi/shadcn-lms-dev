
import React, { useState, useMemo, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useLms } from "@/context/LmsContext";
import { useAuth } from "@/context/AuthContext";
import {
  BookMarked,
  BookOpen,
  Search,
  Plus,
  Pencil,
  Trash2,
  ChevronRight,
  Layers,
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
import { BOARDS, STUDY_MEDIUMS } from "@/data/board-config";
import { getGroupsByClass } from "@/data/academic-groups";

const getOptionId = (item) => {
  if (typeof item === "string") return item;
  return String(item?.id ?? item?.value ?? item?.key ?? "");
};

const getOptionName = (item) => {
  if (typeof item === "string") {
    return item.charAt(0).toUpperCase() + item.slice(1);
  }

  return (
    item?.name ||
    item?.label ||
    item?.title ||
    item?.value ||
    item?.id ||
    ""
  );
};

const normalize = (value) =>
  String(value ?? "")
    .trim()
    .toLowerCase()
    .replace(/[\s_-]+/g, "");

const getStudentGroup = (profile) =>
  profile?.groupId ||
  profile?.academicGroupId ||
  profile?.academicGroup ||
  profile?.group ||
  "";

const getStudentMedium = (profile) =>
  profile?.medium ||
  profile?.studyMedium ||
  profile?.language ||
  "";

const initialFormData = {
  title: "",
  classId: "",
  subjectId: "",
  boardId: "",
  groupId: "",
  medium: "",
  author: "",
  board: "",
  edition: "",
  description: "",
  totalChapters: "",
  pdfUrl: "",
};

export default function BooksPage() {
  const navigate = useNavigate();

  const {
    classes,
    subjects,
    books,
    chapters,
    addBook,
    updateBook,
    deleteBook,
    loadingLms,
  } = useLms();

  const { userProfile, isAdmin } = useAuth();

  const [search, setSearch] = useState("");
  const [selectedClass, setSelectedClass] = useState("all");
  const [selectedSubject, setSelectedSubject] = useState("all");

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingBook, setEditingBook] = useState(null);
  const [formData, setFormData] = useState(initialFormData);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const studentClassId = !isAdmin
    ? userProfile?.classId || ""
    : "";

  const studentClass = useMemo(
    () =>
      classes.find(
        (item) => String(item.id) === String(studentClassId)
      ),
    [classes, studentClassId]
  );

  const studentBoardId =
    userProfile?.boardId || studentClass?.boardId || "";

  const studentGroupId = getStudentGroup(userProfile);
  const studentMedium = getStudentMedium(userProfile);

  useEffect(() => {
    if (!isAdmin && studentClassId) {
      setSelectedClass(String(studentClassId));
    }
  }, [isAdmin, studentClassId]);

  const getClassGroups = (classId) => {
    const selected = classes.find(
      (item) => String(item.id) === String(classId)
    );

    if (!selected?.grade) return [];

    return getGroupsByClass(Number(selected.grade)) || [];
  };

  const availableSubjects = useMemo(() => {
    if (!formData.classId) return [];

    return subjects.filter(
      (subject) =>
        String(subject.classId) === String(formData.classId)
    );
  }, [subjects, formData.classId]);

  const availableGroups = useMemo(() => {
    const selected = classes.find(
      (item) => String(item.id) === String(formData.classId)
    );

    if (!selected?.grade) return [];

    return getGroupsByClass(Number(selected.grade)) || [];
  }, [classes, formData.classId]);

  const selectedClassRecord = classes.find(
    (item) => String(item.id) === String(formData.classId)
  );

  const selectedBoard = BOARDS.find(
    (item) =>
      String(item.id) === String(selectedClassRecord?.boardId)
  );

  const matchesStudentOptions = (book) => {
    const bookClass = classes.find(
      (item) => String(item.id) === String(book.classId)
    );

    const linkedSubject = subjects.find(
      (item) => String(item.id) === String(book.subjectId)
    );

    const bookBoardId =
      book.boardId ||
      linkedSubject?.boardId ||
      bookClass?.boardId ||
      "";

    const bookGroupId =
      book.groupId ||
      linkedSubject?.groupId ||
      "";

    const bookMedium =
      book.medium ||
      linkedSubject?.medium ||
      "";

    if (
      bookBoardId &&
      normalize(bookBoardId) !== normalize(studentBoardId)
    ) {
      return false;
    }

    if (
      bookGroupId &&
      normalize(bookGroupId) !== "all" &&
      normalize(bookGroupId) !== normalize(studentGroupId)
    ) {
      return false;
    }

    if (
      bookMedium &&
      normalize(bookMedium) !== "all" &&
      normalize(bookMedium) !== normalize(studentMedium)
    ) {
      return false;
    }

    return true;
  };

  const filteredBooks = useMemo(() => {
    return books.filter((book) => {
      if (!isAdmin) {
        if (
          !studentClassId ||
          String(book.classId) !== String(studentClassId)
        ) {
          return false;
        }

        if (!matchesStudentOptions(book)) {
          return false;
        }
      } else if (
        selectedClass !== "all" &&
        String(book.classId) !== String(selectedClass)
      ) {
        return false;
      }

      if (
        selectedSubject !== "all" &&
        String(book.subjectId) !== String(selectedSubject)
      ) {
        return false;
      }

      if (search.trim()) {
        const query = search.trim().toLowerCase();

        const searchableText = [
          book.title,
          book.author,
          book.description,
          book.edition,
          book.board,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();

        if (!searchableText.includes(query)) {
          return false;
        }
      }

      return true;
    });
  }, [
    books,
    classes,
    subjects,
    isAdmin,
    studentClassId,
    studentBoardId,
    studentGroupId,
    studentMedium,
    selectedClass,
    selectedSubject,
    search,
  ]);

  const updateFormField = (field, value) => {
    setFormData((previous) => ({
      ...previous,
      [field]: value,
    }));
  };

  const openAddModal = () => {
    setEditingBook(null);

    const initialClassId =
      selectedClass !== "all"
        ? selectedClass
        : !isAdmin
          ? studentClassId
          : classes[0]?.id || "";

    const classRecord = classes.find(
      (item) => String(item.id) === String(initialClassId)
    );

    const initialSubject = subjects.find(
      (item) =>
        String(item.classId) === String(initialClassId)
    );

    setFormData({
      ...initialFormData,
      classId: String(initialClassId || ""),
      subjectId: initialSubject?.id || "",
      boardId: classRecord?.boardId || "",
    });

    setIsModalOpen(true);
  };

  const openEditModal = (book, event) => {
    event.stopPropagation();

    setEditingBook(book);

    setFormData({
      title: book.title || "",
      classId: book.classId || "",
      subjectId: book.subjectId || "",
      boardId: book.boardId || "",
      groupId: book.groupId || "",
      medium: book.medium || "",
      author: book.author || "",
      board: book.board || "",
      edition: book.edition || "",
      description: book.description || "",
      totalChapters: book.totalChapters ?? "",
      pdfUrl: book.pdfUrl || "",
    });

    setIsModalOpen(true);
  };

  const handleDelete = async (bookId, title, event) => {
    event.stopPropagation();

    const linkedChapters = chapters.filter(
      (chapter) =>
        String(chapter.bookId) === String(bookId)
    );

    const warning = linkedChapters.length
      ? `\n\nThis book has ${linkedChapters.length} linked chapter(s). They will also be deleted if your service performs book chapter cleanup.`
      : "";

    if (
      !window.confirm(
        `Are you sure you want to delete "${title}"?${warning}`
      )
    ) {
      return;
    }

    try {
      await deleteBook(bookId);
      toast.success("Book deleted.");
    } catch (error) {
      console.error("Delete book failed:", error);
      toast.error("Could not delete the book.");
    }
  };

  const handleClassChange = (classId) => {
    const classRecord = classes.find(
      (item) => String(item.id) === String(classId)
    );

    const firstSubject = subjects.find(
      (item) => String(item.classId) === String(classId)
    );

    setFormData((previous) => ({
      ...previous,
      classId,
      subjectId: firstSubject?.id || "",
      boardId: classRecord?.boardId || "",
      groupId: "",
    }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();

    if (!formData.title.trim()) {
      toast.error("Please enter a book title.");
      return;
    }

    if (!formData.classId) {
      toast.error("Please select a class.");
      return;
    }

    if (!formData.subjectId) {
      toast.error("Please select a subject.");
      return;
    }

    const classRecord = classes.find(
      (item) =>
        String(item.id) === String(formData.classId)
    );

    if (!classRecord) {
      toast.error("Selected class was not found.");
      return;
    }

    const selectedSubjectRecord = subjects.find(
      (subject) =>
        String(subject.id) === String(formData.subjectId) &&
        String(subject.classId) === String(formData.classId)
    );

    if (!selectedSubjectRecord) {
      toast.error("Please select a subject belonging to this class.");
      return;
    }

    if (
      formData.groupId &&
      !availableGroups.some(
        (group) =>
          getOptionId(group) === String(formData.groupId)
      )
    ) {
      toast.error("Please select a valid academic group.");
      return;
    }

    const totalChapters =
      formData.totalChapters === ""
        ? 0
        : Number(formData.totalChapters);

    if (
      formData.totalChapters !== "" &&
      (!Number.isInteger(totalChapters) || totalChapters < 0)
    ) {
      toast.error("Enter a valid chapter count.");
      return;
    }

    if (formData.pdfUrl.trim()) {
      try {
        const parsedUrl = new URL(formData.pdfUrl.trim());

        if (!["http:", "https:"].includes(parsedUrl.protocol)) {
          toast.error("PDF URL must start with HTTP or HTTPS.");
          return;
        }
      } catch {
        toast.error("Please enter a valid PDF URL.");
        return;
      }
    }

    const payload = {
      title: formData.title.trim(),
      classId: String(formData.classId),
      subjectId: String(formData.subjectId),
      boardId: classRecord.boardId || "",
      groupId: formData.groupId || "",
      medium: formData.medium || "",
      author: formData.author.trim(),
      board: formData.board.trim(),
      edition: formData.edition.trim(),
      description: formData.description.trim(),
      totalChapters,
      pdfUrl: formData.pdfUrl.trim(),
    };

    setIsSubmitting(true);

    try {
      if (editingBook) {
        await updateBook(editingBook.id, payload);
        toast.success("Book updated.");
      } else {
        await addBook(payload);
        toast.success("Book added.");
      }

      setIsModalOpen(false);
      setEditingBook(null);
      setFormData(initialFormData);
    } catch (error) {
      console.error("Save book failed:", error);
      toast.error("Could not save the book.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const getBookChapterCount = (book) =>
    chapters.filter(
      (chapter) =>
        String(chapter.bookId) === String(book.id)
    ).length;

  const visibleSubjects = subjects.filter((subject) => {
    if (!isAdmin) {
      return (
        String(subject.classId) === String(studentClassId)
      );
    }

    return (
      selectedClass === "all" ||
      String(subject.classId) === String(selectedClass)
    );
  });

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-6 animate-in fade-in duration-300">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border pb-5">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs px-2.5 py-0.5 rounded-full font-bold bg-primary/10 text-primary border border-primary/20">
              Textbook Library
            </span>

            {!isAdmin && userProfile?.className && (
              <span className="text-xs px-2.5 py-0.5 rounded-full font-semibold bg-secondary text-secondary-foreground border border-border">
                {userProfile.className}
              </span>
            )}
          </div>

          <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-foreground mt-1.5">
            {isAdmin ? "Manage Textbooks" : "My Class Textbooks"}
          </h1>

          <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
            {isAdmin
              ? "Manage books by examination board, class, academic group and study medium."
              : "Browse textbooks assigned to your admission class and study details."}
          </p>
        </div>

        {isAdmin && (
          <Button
            onClick={openAddModal}
            className="text-xs h-9 rounded-xl font-bold gap-1.5 shrink-0"
          >
            <Plus className="w-4 h-4" />
            Add Book
          </Button>
        )}
      </div>

      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 p-3.5 rounded-2xl bg-card border border-border/80 shadow-sm">
        <div className="relative flex-1 w-full max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input
            placeholder="Search books by title, author or edition..."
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
            onChange={(event) =>
              setSelectedSubject(event.target.value)
            }
            className="h-9 rounded-xl border border-input bg-background px-3 text-xs text-foreground focus:outline-none font-medium"
          >
            <option value="all">All Subjects</option>

            {visibleSubjects.map((subject) => (
              <option key={subject.id} value={subject.id}>
                {subject.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {loadingLms ? (
        <div className="text-center py-16 text-sm text-muted-foreground">
          Loading textbooks...
        </div>
      ) : filteredBooks.length === 0 ? (
        <div className="text-center py-16 px-4 bg-card border border-dashed border-border rounded-2xl space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-primary/10 text-primary flex items-center justify-center mx-auto">
            <BookMarked className="w-7 h-7" />
          </div>

          <div>
            <h3 className="text-base font-bold text-foreground">
              No books found
            </h3>

            <p className="text-xs text-muted-foreground max-w-md mx-auto mt-1">
              {isAdmin
                ? "No books match the selected filters. Add a book to get started."
                : "No books are currently available for your admission details. Please contact your administrator."}
            </p>
          </div>

          {isAdmin && (
            <Button
              onClick={openAddModal}
              size="sm"
              className="rounded-xl font-bold text-xs gap-1.5"
            >
              <Plus className="w-4 h-4" />
              Add Book
            </Button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredBooks.map((book) => {
            const matchSubject = subjects.find(
              (subject) =>
                String(subject.id) === String(book.subjectId)
            );

            const matchClass = classes.find(
              (item) =>
                String(item.id) === String(book.classId)
            );

            const bookBoardId =
              book.boardId ||
              matchSubject?.boardId ||
              matchClass?.boardId;

            const board = BOARDS.find(
              (item) =>
                String(item.id) === String(bookBoardId)
            );

            const chapterCount = getBookChapterCount(book);

            const groupId =
              book.groupId || matchSubject?.groupId;

            const medium =
              book.medium || matchSubject?.medium;

            const groupName = getClassGroups(book.classId).find(
              (group) =>
                normalize(getOptionId(group)) === normalize(groupId)
            );

            return (
              <div
                key={book.id}
                className="group p-5 rounded-2xl bg-card border border-border/80 hover:border-primary/50 hover:shadow-lg transition-all duration-200 flex flex-col justify-between relative overflow-hidden"
              >
                <div className="space-y-3.5">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/20">
                      {matchClass?.name || "Class not set"}
                    </span>

                    {book.edition && (
                      <span className="text-[10px] font-mono text-muted-foreground">
                        {book.edition}
                      </span>
                    )}
                  </div>

                  <div className="flex items-start gap-3">
                    <div className="w-12 h-14 rounded-xl bg-gradient-to-tr from-teal-600/20 to-cyan-500/20 text-primary border border-primary/20 flex items-center justify-center shrink-0">
                      <BookOpen className="w-6 h-6" />
                    </div>

                    <div className="min-w-0">
                      <h3 className="font-black text-sm text-foreground group-hover:text-primary transition-colors line-clamp-2">
                        {book.title}
                      </h3>

                      {book.author && (
                        <p className="text-xs text-muted-foreground truncate">
                          {book.author}
                        </p>
                      )}

                      <div className="text-[11px] font-semibold text-primary mt-1">
                        {matchSubject?.name || "Subject not assigned"}
                      </div>
                    </div>
                  </div>

                  {book.description && (
                    <p className="text-xs text-muted-foreground line-clamp-2 leading-relaxed">
                      {book.description}
                    </p>
                  )}

                  <div className="flex items-center gap-2 flex-wrap text-[11px] text-muted-foreground border-t border-border/60 pt-3">
                    <span className="flex items-center gap-1 font-semibold text-foreground">
                      <Layers className="w-3.5 h-3.5 text-primary" />
                      {chapterCount || book.totalChapters || 0} Chapters
                    </span>

                    {board?.name && (
                      <span className="px-2 py-0.5 rounded-md bg-secondary">
                        {board.name}
                      </span>
                    )}

                    {groupId && (
                      <span className="px-2 py-0.5 rounded-md bg-secondary">
                        {getOptionName(groupName) || groupId}
                      </span>
                    )}

                    {medium && (
                      <span className="px-2 py-0.5 rounded-md bg-secondary">
                        {getOptionName(
                          STUDY_MEDIUMS.find(
                            (item) =>
                              normalize(getOptionId(item)) ===
                              normalize(medium)
                          ) || medium
                        )}
                      </span>
                    )}
                  </div>
                </div>

                <div className="mt-4 pt-3 border-t border-border/60 flex items-center justify-between gap-2">
                  <Button
                    size="sm"
                    disabled={!book.classId || !book.subjectId}
                    onClick={() =>
                      navigate(
                        `/classes/${book.classId}/subjects/${book.subjectId}/books/${book.id}/chapters`
                      )
                    }
                    className="text-xs font-bold rounded-xl h-8 gap-1.5 flex-1"
                  >
                    <BookOpen className="w-3.5 h-3.5" />
                    View Chapters
                    <ChevronRight className="w-3.5 h-3.5" />
                  </Button>

                  {book.pdfUrl && (
                    <a
                      href={book.pdfUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(event) => event.stopPropagation()}
                      className="p-2 rounded-lg text-muted-foreground hover:text-primary hover:bg-muted"
                      title="Open PDF"
                    >
                      <ExternalLink className="w-4 h-4" />
                    </a>
                  )}

                  {isAdmin && (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={(event) =>
                          openEditModal(book, event)
                        }
                        className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted"
                        title="Edit Book"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={(event) =>
                          handleDelete(book.id, book.title, event)
                        }
                        className="p-1.5 rounded-lg text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                        title="Delete Book"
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
          if (!isSubmitting) {
            setIsModalOpen(open);
          }
        }}
      >
        <DialogContent className="max-w-md rounded-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <BookMarked className="w-5 h-5 text-primary" />
              {editingBook ? "Edit Book" : "Add Book"}
            </DialogTitle>
          </DialogHeader>

          <form
            onSubmit={handleSubmit}
            className="space-y-3.5 py-2 text-xs"
          >
            <div className="space-y-1">
              <Label className="text-xs font-bold">
                Book Title
              </Label>

              <Input
                placeholder="Enter textbook title"
                value={formData.title}
                onChange={(event) =>
                  updateFormField("title", event.target.value)
                }
                className="h-9 text-xs rounded-xl"
                required
              />
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-bold">
                Target Class
              </Label>

              <select
                value={formData.classId}
                onChange={(event) =>
                  handleClassChange(event.target.value)
                }
                className="w-full h-9 rounded-xl border border-input bg-background px-3 text-xs text-foreground"
                required
              >
                <option value="">Select Class...</option>

                {classes.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-bold">
                Examination Board
              </Label>

              <Input
                value={
                  selectedBoard?.name ||
                  (selectedClassRecord?.boardId
                    ? selectedClassRecord.boardId
                    : "Board not assigned to this class")
                }
                readOnly
                className="h-9 text-xs rounded-xl bg-muted"
              />

              <p className="text-[10px] text-muted-foreground">
                Board is inherited from the selected class.
              </p>
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-bold">
                Subject
              </Label>

              <select
                value={formData.subjectId}
                onChange={(event) =>
                  updateFormField("subjectId", event.target.value)
                }
                className="w-full h-9 rounded-xl border border-input bg-background px-3 text-xs text-foreground"
                required
              >
                <option value="">Select Subject...</option>

                {availableSubjects.map((subject) => (
                  <option key={subject.id} value={subject.id}>
                    {subject.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs font-bold">
                  Academic Group
                </Label>

                <select
                  value={formData.groupId}
                  onChange={(event) =>
                    updateFormField("groupId", event.target.value)
                  }
                  className="w-full h-9 rounded-xl border border-input bg-background px-3 text-xs text-foreground"
                >
                  <option value="">All / Not specified</option>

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

              <div className="space-y-1">
                <Label className="text-xs font-bold">
                  Study Medium
                </Label>

                <select
                  value={formData.medium}
                  onChange={(event) =>
                    updateFormField("medium", event.target.value)
                  }
                  className="w-full h-9 rounded-xl border border-input bg-background px-3 text-xs text-foreground"
                >
                  <option value="">All / Not specified</option>

                  {STUDY_MEDIUMS.map((item) => (
                    <option
                      key={getOptionId(item)}
                      value={getOptionId(item)}
                    >
                      {getOptionName(item)}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs font-bold">
                  Author / Publisher
                </Label>

                <Input
                  value={formData.author}
                  onChange={(event) =>
                    updateFormField("author", event.target.value)
                  }
                  className="h-9 text-xs rounded-xl"
                />
              </div>

              <div className="space-y-1">
                <Label className="text-xs font-bold">
                  Total Chapters
                </Label>

                <Input
                  type="number"
                  min={0}
                  step={1}
                  value={formData.totalChapters}
                  onChange={(event) =>
                    updateFormField(
                      "totalChapters",
                      event.target.value
                    )
                  }
                  className="h-9 text-xs rounded-xl"
                />
              </div>
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-bold">
                Publisher / Board Details
              </Label>

              <Input
                placeholder="Optional publisher details"
                value={formData.board}
                onChange={(event) =>
                  updateFormField("board", event.target.value)
                }
                className="h-9 text-xs rounded-xl"
              />
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-bold">
                Edition
              </Label>

              <Input
                placeholder="Enter verified edition, if known"
                value={formData.edition}
                onChange={(event) =>
                  updateFormField("edition", event.target.value)
                }
                className="h-9 text-xs rounded-xl"
              />
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-bold">
                PDF URL
              </Label>

              <Input
                type="url"
                placeholder="https://..."
                value={formData.pdfUrl}
                onChange={(event) =>
                  updateFormField("pdfUrl", event.target.value)
                }
                className="h-9 text-xs rounded-xl"
              />
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-bold">
                Description
              </Label>

              <Textarea
                rows={2}
                placeholder="Optional book description..."
                value={formData.description}
                onChange={(event) =>
                  updateFormField("description", event.target.value)
                }
                className="text-xs rounded-xl"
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
                  : editingBook
                    ? "Save Changes"
                    : "Create Book"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
