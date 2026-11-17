
import React, { useState, useMemo } from "react";
import { useLms } from "@/context/LmsContext";
import { useAuth } from "@/context/AuthContext";
import {
  Trophy,
  CheckCircle2,
  XCircle,
  Search,
  Download,
  HelpCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import toast from "react-hot-toast";

export default function ResultsPage() {
  const { classes = [], studentAttempts = [], allQuizAttempts = [] } = useLms();
  const { user, userProfile, isAdmin } = useAuth();

  const [selectedClass, setSelectedClass] = useState("all");
  const [search, setSearch] = useState("");
  const [showHistory, setShowHistory] = useState(false);

  // Students can only access their own attempts from their assigned class.
  // Missing user ID or class ID means no results are shown.
  const sourceAttempts = useMemo(() => {
    if (isAdmin) {
      return Array.isArray(allQuizAttempts) ? allQuizAttempts : [];
    }

    if (!user?.uid || !userProfile?.classId) {
      return [];
    }

    return (Array.isArray(studentAttempts) ? studentAttempts : []).filter(
      (attempt) =>
        String(attempt.userId) === String(user.uid) &&
        attempt.classId != null &&
        String(attempt.classId) === String(userProfile.classId)
    );
  }, [isAdmin, allQuizAttempts, studentAttempts, user?.uid, userProfile?.classId]);

  const filteredResults = useMemo(() => {
    return sourceAttempts.filter((result) => {
      if (
        isAdmin &&
        selectedClass !== "all" &&
        String(result.classId) !== String(selectedClass)
      ) {
        return false;
      }

      if (!showHistory && result.isCurrentResult === false) {
        return false;
      }

      if (search.trim()) {
        const query = search.trim().toLowerCase();

        const matchTitle = (result.quizTitle || "")
          .toLowerCase()
          .includes(query);

        const matchUser = (result.userName || "")
          .toLowerCase()
          .includes(query);

        const matchEmail = (result.userEmail || "")
          .toLowerCase()
          .includes(query);

        return matchTitle || (isAdmin && (matchUser || matchEmail));
      }

      return true;
    });
  }, [sourceAttempts, isAdmin, selectedClass, search, showHistory]);

  const currentResults = useMemo(
    () => filteredResults.filter((result) => result.isCurrentResult !== false),
    [filteredResults]
  );

  const totalCount = currentResults.length;
  const passedCount = currentResults.filter((result) => result.passed).length;
  const passRate =
    totalCount > 0 ? Math.round((passedCount / totalCount) * 100) : 0;

  const avgScore =
    totalCount > 0
      ? Math.round(
          currentResults.reduce(
            (total, result) => total + (Number(result.percentage) || 0),
            0
          ) / totalCount
        )
      : 0;

  const handleExport = () => {
    if (filteredResults.length === 0) {
      toast.error("No results available to export.");
      return;
    }

    try {
      const headers = [
        "Assessment",
        ...(isAdmin ? ["Student", "Email"] : []),
        "Class",
        "Score",
        "Total Questions",
        "Percentage",
        "Status",
        "Submitted At",
      ];

      const rows = filteredResults.map((result) => {
        const matchClass = classes.find(
          (item) => String(item.id) === String(result.classId)
        );

        const submittedAt =
          result.submittedAtString ||
          (result.submittedAt?.toDate
            ? result.submittedAt.toDate().toLocaleString()
            : "");

        return [
          result.quizTitle || "Chapter Assessment",
          ...(isAdmin
            ? [result.userName || "Student", result.userEmail || ""]
            : []),
          matchClass?.name || result.classId || "Class",
          result.score ?? 0,
          result.totalQuestions ?? 0,
          `${result.percentage ?? 0}%`,
          result.passed ? "Passed" : "Failed",
          submittedAt,
        ];
      });

      const escapeCsv = (value) =>
        `"${String(value ?? "").replace(/"/g, '""')}"`;

      const csv = [headers, ...rows]
        .map((row) => row.map(escapeCsv).join(","))
        .join("\n");

      const blob = new Blob(["\uFEFF" + csv], {
        type: "text/csv;charset=utf-8;",
      });

      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");

      link.href = url;
      link.download = "assessment-results.csv";
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      toast.success("Results exported successfully.");
    } catch (error) {
      console.error("Results export failed:", error);
      toast.error("Unable to export results.");
    }
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-6 animate-in fade-in duration-300">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border pb-6">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs px-2.5 py-0.5 rounded-full font-semibold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
              Exam Analytics & Scorecards
            </span>

            {!isAdmin && userProfile?.className && (
              <span className="text-xs px-2.5 py-0.5 rounded-full font-semibold bg-muted text-muted-foreground border border-border">
                {userProfile.className} Only
              </span>
            )}
          </div>

          <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-foreground mt-1">
            {isAdmin
              ? "Academic Examination Results"
              : "My Assessment Results"}
          </h1>

          <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
            {isAdmin
              ? "Official student scorecards, passing percentages, and class-wise submissions."
              : "Your chapter assessments, quiz scores, and examination results."}
          </p>
        </div>

        <Button
          variant="outline"
          onClick={handleExport}
          className="gap-2 self-start sm:self-auto text-xs h-9 rounded-xl font-semibold"
        >
          <Download className="h-4 w-4" />
          Export Grade Sheet
        </Button>
      </div>

      {/* Summary Scorecards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
        <div className="bg-gradient-to-br from-primary/15 via-primary/5 to-transparent border border-primary/30 rounded-3xl p-5 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-primary uppercase tracking-wider">
              {isAdmin ? "Total Attempts" : "Assessments Taken"}
            </span>
            <HelpCircle className="h-5 w-5 text-primary" />
          </div>

          <div className="text-3xl font-black text-foreground">
            {totalCount}
          </div>

          <p className="text-xs text-muted-foreground">
            {passedCount} passed successfully
          </p>
        </div>

        <div className="bg-gradient-to-br from-emerald-500/15 via-emerald-500/5 to-transparent border border-emerald-500/30 rounded-3xl p-5 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider">
              Pass Rate
            </span>
            <CheckCircle2 className="h-5 w-5 text-emerald-500" />
          </div>

          <div className="text-3xl font-black text-foreground">
            {passRate}%
          </div>

          <p className="text-xs text-muted-foreground">
            Based on completed assessments
          </p>
        </div>

        <div className="bg-gradient-to-br from-amber-500/15 via-amber-500/5 to-transparent border border-amber-500/30 rounded-3xl p-5 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-amber-600 dark:text-amber-400 uppercase tracking-wider">
              Average Performance
            </span>
            <Trophy className="h-5 w-5 text-amber-500" />
          </div>

          <div className="text-3xl font-black text-foreground">
            {avgScore}%
          </div>

          <p className="text-xs text-muted-foreground">
            Cumulative average score
          </p>
        </div>
      </div>

      {/* Results Table */}
      <div className="bg-card border border-border rounded-3xl overflow-hidden shadow-sm">
        <div className="p-4 border-b border-border flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-2 w-full sm:w-auto">
            <div className="relative w-full sm:w-72">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />

              <Input
                placeholder={
                  isAdmin
                    ? "Search by student or quiz..."
                    : "Search your tests..."
                }
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                className="pl-9 h-9 text-xs rounded-xl"
              />
            </div>

            {sourceAttempts.some(
              (attempt) => attempt.isCurrentResult === false
            ) && (
              <Button
                type="button"
                variant="outline"
                onClick={() => setShowHistory((visible) => !visible)}
                className="shrink-0 h-9 rounded-xl text-xs"
              >
                {showHistory ? "Hide history" : "Show history"}
              </Button>
            )}
          </div>

          {/* Admin Class Selector */}
          {isAdmin && (
            <div className="flex items-center gap-1.5 text-xs overflow-x-auto w-full sm:w-auto py-1">
              <button
                type="button"
                onClick={() => setSelectedClass("all")}
                className={`px-3 py-1 rounded-xl font-bold transition text-xs ${
                  selectedClass === "all"
                    ? "bg-primary text-primary-foreground shadow-sm"
                    : "bg-muted text-muted-foreground hover:text-foreground"
                }`}
              >
                All Classes
              </button>

              {classes.map((item) => (
                <button
                  type="button"
                  key={item.id}
                  onClick={() => setSelectedClass(String(item.id))}
                  className={`px-3 py-1 rounded-xl font-bold transition text-xs whitespace-nowrap ${
                    selectedClass === String(item.id)
                      ? "bg-primary text-primary-foreground shadow-sm"
                      : "bg-muted text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {item.name}
                </button>
              ))}
            </div>
          )}
        </div>

        {filteredResults.length === 0 ? (
          <div className="text-center py-16 px-4 space-y-3">
            <Trophy className="w-10 h-10 text-muted-foreground/40 mx-auto" />

            <h3 className="text-sm font-bold text-foreground">
              No examination results found
            </h3>

            <p className="text-xs text-muted-foreground">
              {!isAdmin
                ? !userProfile?.classId
                  ? "Your class has not been assigned to your account yet."
                  : "You have not attempted any assessment quizzes for your class yet."
                : "No student submissions match your filter."}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-muted/50 text-muted-foreground uppercase border-b border-border text-[10px] font-bold tracking-wider">
                <tr>
                  <th className="px-5 py-3.5">Assessment Title</th>

                  {isAdmin && (
                    <th className="px-4 py-3.5">Student</th>
                  )}

                  <th className="px-4 py-3.5">Class</th>
                  <th className="px-4 py-3.5 text-center">Score</th>
                  <th className="px-4 py-3.5 text-center">Percentage</th>
                  <th className="px-4 py-3.5 text-center">Status</th>
                  <th className="px-5 py-3.5 text-right">Date & Time</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-border">
                {filteredResults.map((result, index) => {
                  const matchClass = classes.find(
                    (item) =>
                      String(item.id) === String(result.classId)
                  );

                  return (
                    <tr
                      key={result.id || index}
                      className="hover:bg-muted/30 transition"
                    >
                      <td className="px-5 py-3.5 font-bold text-foreground">
                        {result.quizTitle || "Chapter Assessment"}

                        {result.isCurrentResult === false && (
                          <Badge
                            variant="outline"
                            className="ml-2 rounded-lg text-[10px]"
                          >
                            Superseded
                          </Badge>
                        )}
                      </td>

                      {isAdmin && (
                        <td className="px-4 py-3.5 font-medium text-foreground">
                          <div>{result.userName || "Student"}</div>
                          <div className="text-[10px] text-muted-foreground">
                            {result.userEmail || ""}
                          </div>
                        </td>
                      )}

                      <td className="px-4 py-3.5">
                        <Badge
                          variant="outline"
                          className="rounded-lg text-[10px]"
                        >
                          {matchClass?.name || result.classId || "Class"}
                        </Badge>
                      </td>

                      <td className="px-4 py-3.5 text-center font-bold text-foreground">
                        {result.score ?? 0} / {result.totalQuestions ?? 0}
                      </td>

                      <td className="px-4 py-3.5 text-center font-bold">
                        <span
                          className={
                            result.passed
                              ? "text-emerald-600 dark:text-emerald-400"
                              : "text-destructive"
                          }
                        >
                          {result.percentage ?? 0}%
                        </span>
                      </td>

                      <td className="px-4 py-3.5 text-center">
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full inline-flex items-center gap-1 ${
                            result.passed
                              ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20"
                              : "bg-destructive/10 text-destructive border border-destructive/20"
                          }`}
                        >
                          {result.passed ? (
                            <>
                              <CheckCircle2 className="w-3 h-3" />
                              Passed
                            </>
                          ) : (
                            <>
                              <XCircle className="w-3 h-3" />
                              Failed
                            </>
                          )}
                        </span>
                      </td>

                      <td className="px-5 py-3.5 text-right text-xs text-muted-foreground">
                        {result.submittedAtString ||
                          (result.submittedAt?.toDate
                            ? result.submittedAt.toDate().toLocaleString()
                            : "Recent")}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
