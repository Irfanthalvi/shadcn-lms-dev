
import React, { useState, useEffect, useRef, useMemo } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { registerSchema } from "../validation/auth/register-schema";
import {
  Eye,
  EyeOff,
  Loader2,
  AlertCircle,
  GraduationCap,
  ChevronDown,
  User,
  Mail,
  Lock,
  ArrowRight,
  ShieldAlert,
  CheckCircle2,
  BookOpen,
  Languages,
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/context/AuthContext";
import { subscribeToClasses } from "@/services/lmsService";
import toast from "react-hot-toast";

const boards = [
  { id: "sindh", name: "Sindh Board" },
  { id: "punjab", name: "Punjab Board" },
  { id: "fbise", name: "Federal Board (FBISE)" },
];

const groupsByGrade = {
  8: [],
  9: [
    { id: "science", name: "Science Group" },
    { id: "general", name: "General Group" },
  ],
  10: [
    { id: "science", name: "Science Group" },
    { id: "general", name: "General Group" },
  ],
  11: [
    { id: "pre-medical", name: "Pre-Medical" },
    { id: "pre-engineering", name: "Pre-Engineering" },
    { id: "computer-science", name: "Computer Science" },
    { id: "humanities", name: "Humanities / Arts" },
  ],
  12: [
    { id: "pre-medical", name: "Pre-Medical" },
    { id: "pre-engineering", name: "Pre-Engineering" },
    { id: "computer-science", name: "Computer Science" },
    { id: "humanities", name: "Humanities / Arts" },
  ],
};

const mediumsByBoard = {
  sindh: [
    { id: "english", name: "English" },
    { id: "urdu", name: "Urdu" },
    { id: "sindhi", name: "Sindhi" },
  ],
  punjab: [
    { id: "english", name: "English" },
    { id: "urdu", name: "Urdu" },
  ],
  fbise: [
    { id: "english", name: "English" },
    { id: "urdu", name: "Urdu" },
  ],
};

export default function RegisterForm({ setActive }) {
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [authError, setAuthError] = useState("");
  const [successNotice, setSuccessNotice] = useState(false);

  const [classes, setClasses] = useState([]);
  const [classesLoading, setClassesLoading] = useState(true);
  const [classesError, setClassesError] = useState("");
  const [classesLoadAttempt, setClassesLoadAttempt] = useState(0);

  const isSubmittingRef = useRef(false);

  const { register: registerAuthUser } = useAuth();

  useEffect(() => {
    document.title = "Student Admission Registration — LMS Academy";
  }, []);

  useEffect(() => {
    setClassesLoading(true);
    setClassesError("");

    const unsubscribe = subscribeToClasses(
      (list) => {
        setClasses(list);
        setClassesLoading(false);
      },
      () => {
        setClasses([]);
        setClassesError(
          "Classes could not be loaded. Check your connection or contact an administrator."
        );
        setClassesLoading(false);
      }
    );

    return () => unsubscribe();
  }, [classesLoadAttempt]);

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      name: "",
      email: "",
      password: "",
      boardId: "",
      classId: "",
      groupId: "",
      medium: "",
    },
  });

  const selectedBoardId = watch("boardId");
  const selectedClassId = watch("classId");
  const selectedGroupId = watch("groupId");
  const selectedMedium = watch("medium");

  const selectedBoard = boards.find(
    (board) => board.id === selectedBoardId
  );

  const filteredClasses = useMemo(() => {
    if (!selectedBoardId) return [];

    return classes
      .filter(
        (classItem) =>
          String(classItem.boardId || "").toLowerCase() ===
          selectedBoardId
      )
      .sort((a, b) => Number(a.grade || 0) - Number(b.grade || 0));
  }, [classes, selectedBoardId]);

  const selectedClass = filteredClasses.find(
    (classItem) => String(classItem.id) === String(selectedClassId)
  );

  const selectedGrade = Number(selectedClass?.grade || 0);

  const availableGroups = groupsByGrade[selectedGrade] || [];

  const availableMediums = mediumsByBoard[selectedBoardId] || [];

  const onBoardChange = (boardId) => {
    setValue("boardId", boardId, {
      shouldValidate: true,
      shouldDirty: true,
    });

    setValue("classId", "", { shouldValidate: true });
    setValue("groupId", "", { shouldValidate: true });
    setValue("medium", "", { shouldValidate: true });
  };

  const onClassChange = (classId) => {
    setValue("classId", classId, {
      shouldValidate: true,
      shouldDirty: true,
    });

    setValue("groupId", "", { shouldValidate: true });
  };

  const onSubmit = async (data) => {
    if (isSubmittingRef.current) return;

    isSubmittingRef.current = true;
    setIsLoading(true);
    setAuthError("");

    const selectedBoardItem = boards.find(
      (board) => board.id === data.boardId
    );

    const selectedClassItem = filteredClasses.find(
      (classItem) => String(classItem.id) === String(data.classId)
    );

    const selectedGroup = availableGroups.find(
      (group) => group.id === data.groupId
    );

    const selectedMediumItem = availableMediums.find(
      (medium) => medium.id === data.medium
    );

    if (!selectedBoardItem || !selectedClassItem) {
      setAuthError("Please select a valid board and class.");
      setIsLoading(false);
      isSubmittingRef.current = false;
      return;
    }

    if (availableGroups.length > 0 && !selectedGroup) {
      setAuthError("Please select your academic group.");
      setIsLoading(false);
      isSubmittingRef.current = false;
      return;
    }

    if (!selectedMediumItem) {
      setAuthError("Please select your study medium.");
      setIsLoading(false);
      isSubmittingRef.current = false;
      return;
    }

    try {
      await registerAuthUser(
        data.name.trim(),
        data.email.trim(),
        data.password,
        selectedClassItem.id,
        selectedClassItem.name,
        selectedBoardItem.id,
        selectedBoardItem.name,
        selectedGroup?.id || "",
        selectedGroup?.name || "",
        selectedMediumItem.id
      );

      setSuccessNotice(true);

      toast.success(
        "Application submitted! Awaiting administrator approval before account activation.",
        { duration: 7000 }
      );
    } catch (err) {
      console.error("Registration error:", err);

      setAuthError(
        err?.message ||
          "Registration failed. Please review your details and try again."
      );
    } finally {
      setIsLoading(false);
      isSubmittingRef.current = false;
    }
  };

  if (successNotice) {
    return (
      <div className="w-full bg-card border border-border/80 rounded-3xl p-6 sm:p-8 shadow-xl shadow-black/5 dark:shadow-black/30 text-center space-y-5 animate-in fade-in duration-300">
        <div className="w-16 h-16 rounded-3xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 flex items-center justify-center mx-auto shadow-[0_0_20px_rgba(16,185,129,0.25)]">
          <CheckCircle2 className="w-8 h-8" />
        </div>

        <div className="space-y-2">
          <h2 className="text-2xl font-black text-foreground">
            Admission Registered!
          </h2>

          <p className="text-xs sm:text-sm text-muted-foreground max-w-sm mx-auto leading-relaxed">
            Your admission profile has been created and submitted to the
            institutional admin directory. You will be able to sign in as
            soon as your account is approved.
          </p>
        </div>

        <div className="p-3.5 rounded-2xl bg-muted/40 border border-border text-xs text-muted-foreground flex items-center justify-center gap-2">
          <ShieldAlert className="w-4 h-4 text-primary shrink-0" />
          <span>
            Class access is restricted until administrator authorization.
          </span>
        </div>

        <Button
          onClick={() => setActive("login")}
          className="w-full h-11 text-xs font-bold rounded-xl bg-primary text-primary-foreground shadow-sm hover:brightness-110"
        >
          Return to Sign In
        </Button>
      </div>
    );
  }

  return (
    <div className="w-full bg-card border border-border/80 rounded-3xl p-6 sm:p-8 shadow-xl shadow-black/5 dark:shadow-black/30 backdrop-blur-md animate-in fade-in duration-300">
      <div className="text-center mb-6">
        <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-primary/10 text-primary border border-primary/20 mb-3 shadow-[0_0_15px_var(--color-accent-glow)]">
          <GraduationCap className="w-6 h-6" />
        </div>

        <h2 className="text-2xl sm:text-3xl font-black text-foreground tracking-tight">
          Student Admission
        </h2>

        <p className="text-xs sm:text-sm text-muted-foreground mt-1">
          Select your board and academic details to register
        </p>
      </div>

      {authError && (
        <div className="mb-5 p-3.5 rounded-2xl bg-destructive/10 border border-destructive/20 text-destructive text-xs flex items-start gap-2.5 animate-in shake duration-200">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <div className="flex-1 leading-relaxed font-medium">
            {authError}
          </div>
        </div>
      )}

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        {/* Student Name */}
        <div className="space-y-1.5">
          <Label htmlFor="reg-name" className="text-xs font-bold text-foreground">
            Student Full Name
          </Label>

          <div className="relative">
            <User className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />

            <Input
              id="reg-name"
              type="text"
              placeholder="Enter your full name"
              disabled={isLoading}
              autoComplete="name"
              className="pl-10 h-11 text-xs rounded-xl bg-background/70 border-border focus:border-primary"
              {...register("name")}
            />
          </div>

          {errors.name && (
            <p className="text-[11px] font-medium text-destructive">
              {errors.name.message}
            </p>
          )}
        </div>

        {/* Email */}
        <div className="space-y-1.5">
          <Label htmlFor="reg-email" className="text-xs font-bold text-foreground">
            Email Address
          </Label>

          <div className="relative">
            <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />

            <Input
              id="reg-email"
              type="email"
              placeholder="student@example.com"
              disabled={isLoading}
              autoComplete="email"
              className="pl-10 h-11 text-xs rounded-xl bg-background/70 border-border focus:border-primary"
              {...register("email")}
            />
          </div>

          {errors.email && (
            <p className="text-[11px] font-medium text-destructive">
              {errors.email.message}
            </p>
          )}
        </div>

        {/* Board */}
        <div className="space-y-1.5">
          <Label htmlFor="reg-board" className="text-xs font-bold text-foreground">
            Select Education Board
          </Label>

          <div className="relative">
            <BookOpen className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-primary pointer-events-none" />

            <select
              id="reg-board"
              disabled={isLoading}
              value={selectedBoardId || ""}
              onChange={(e) => onBoardChange(e.target.value)}
              className="w-full h-11 pl-10 pr-10 rounded-xl border border-border bg-background/70 text-xs font-semibold text-foreground appearance-none focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary disabled:opacity-50"
            >
              <option value="">Select your education board...</option>

              {boards.map((board) => (
                <option key={board.id} value={board.id}>
                  {board.name}
                </option>
              ))}
            </select>

            <ChevronDown className="absolute right-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
          </div>

          {errors.boardId && (
            <p className="text-[11px] font-medium text-destructive">
              {errors.boardId.message}
            </p>
          )}
        </div>

        {/* Class */}
        <div className="space-y-1.5">
          <Label htmlFor="reg-class" className="text-xs font-bold text-foreground">
            Select Your Class
          </Label>

          <div className="relative">
            <GraduationCap className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-primary pointer-events-none" />

            <select
              id="reg-class"
              disabled={
                isLoading ||
                !selectedBoardId ||
                classesLoading ||
                Boolean(classesError) ||
                filteredClasses.length === 0
              }
              value={selectedClassId || ""}
              onChange={(e) => onClassChange(e.target.value)}
              className="w-full h-11 pl-10 pr-10 rounded-xl border border-border bg-background/70 text-xs font-semibold text-foreground appearance-none focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary disabled:opacity-50"
            >
              <option value="">
                {!selectedBoardId
                  ? "Select a board first"
                  : classesLoading
                    ? "Loading classes..."
                    : filteredClasses.length === 0
                      ? "No classes available for this board"
                      : "Select your academic class..."}
              </option>

              {filteredClasses.map((classItem) => (
                <option
                  key={classItem.id}
                  value={classItem.id}
                  className="bg-card text-foreground"
                >
                  {classItem.name}
                </option>
              ))}
            </select>

            <ChevronDown className="absolute right-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
          </div>

          {errors.classId && (
            <p className="text-[11px] font-medium text-destructive">
              {errors.classId.message}
            </p>
          )}

          {selectedBoardId && !classesLoading && filteredClasses.length === 0 && (
            <p className="text-[11px] text-muted-foreground">
              No classes have been added for {selectedBoard?.name} yet.
              Please contact an administrator.
            </p>
          )}

          {classesError && (
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-destructive">
              <span>{classesError}</span>

              <button
                type="button"
                onClick={() => setClassesLoadAttempt((attempt) => attempt + 1)}
                className="font-bold underline underline-offset-2"
              >
                Try again
              </button>
            </div>
          )}
        </div>

        {/* Academic Group */}
        {selectedClass && availableGroups.length > 0 && (
          <div className="space-y-1.5">
            <Label htmlFor="reg-group" className="text-xs font-bold text-foreground">
              Select Academic Group
            </Label>

            <div className="relative">
              <BookOpen className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-primary pointer-events-none" />

              <select
                id="reg-group"
                disabled={isLoading}
                value={selectedGroupId || ""}
                onChange={(e) =>
                  setValue("groupId", e.target.value, {
                    shouldValidate: true,
                    shouldDirty: true,
                  })
                }
                className="w-full h-11 pl-10 pr-10 rounded-xl border border-border bg-background/70 text-xs font-semibold text-foreground appearance-none focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary disabled:opacity-50"
              >
                <option value="">Select your academic group...</option>

                {availableGroups.map((group) => (
                  <option key={group.id} value={group.id}>
                    {group.name}
                  </option>
                ))}
              </select>

              <ChevronDown className="absolute right-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
            </div>

            {!selectedGroupId && (
              <p className="text-[11px] text-muted-foreground">
                Select the group you are enrolled in.
              </p>
            )}
          </div>
        )}

        {/* Medium */}
        <div className="space-y-1.5">
          <Label htmlFor="reg-medium" className="text-xs font-bold text-foreground">
            Select Study Medium
          </Label>

          <div className="relative">
            <Languages className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-primary pointer-events-none" />

            <select
              id="reg-medium"
              disabled={isLoading || !selectedBoardId}
              value={selectedMedium || ""}
              onChange={(e) =>
                setValue("medium", e.target.value, {
                  shouldValidate: true,
                  shouldDirty: true,
                })
              }
              className="w-full h-11 pl-10 pr-10 rounded-xl border border-border bg-background/70 text-xs font-semibold text-foreground appearance-none focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary disabled:opacity-50"
            >
              <option value="">
                {selectedBoardId
                  ? "Select your study medium..."
                  : "Select a board first"}
              </option>

              {availableMediums.map((medium) => (
                <option key={medium.id} value={medium.id}>
                  {medium.name}
                </option>
              ))}
            </select>

            <ChevronDown className="absolute right-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
          </div>

          {errors.medium && (
            <p className="text-[11px] font-medium text-destructive">
              {errors.medium.message}
            </p>
          )}
        </div>

        {/* Password */}
        <div className="space-y-1.5">
          <Label htmlFor="reg-password" className="text-xs font-bold text-foreground">
            Create Password
          </Label>

          <div className="relative">
            <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />

            <Input
              id="reg-password"
              type={showPassword ? "text" : "password"}
              placeholder="Minimum 8 characters"
              disabled={isLoading}
              autoComplete="new-password"
              className="pl-10 pr-10 h-11 text-xs rounded-xl bg-background/70 border-border focus:border-primary"
              {...register("password")}
            />

            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              className="absolute right-3.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
              tabIndex={-1}
              aria-label={showPassword ? "Hide password" : "Show password"}
            >
              {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>

          {errors.password && (
            <p className="text-[11px] font-medium text-destructive">
              {errors.password.message}
            </p>
          )}
        </div>

        {/* Submit */}
        <Button
          type="submit"
          className="w-full h-11 text-sm font-bold rounded-xl bg-gradient-to-r from-teal-600 via-teal-500 to-cyan-500 text-white shadow-[0_4px_20px_var(--color-accent-glow)] hover:shadow-[0_6px_28px_var(--color-accent-glow)] hover:brightness-110 hover:-translate-y-0.5 active:translate-y-0 transition-all gap-2 mt-2"
          disabled={
            isLoading ||
            classesLoading ||
            !selectedBoardId ||
            !selectedClassId ||
            !selectedMedium ||
            filteredClasses.length === 0
          }
        >
          {isLoading ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              Submitting Admission...
            </>
          ) : classesLoading ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              Loading Classes...
            </>
          ) : (
            <>
              Register for Admission
              <ArrowRight className="w-4 h-4" />
            </>
          )}
        </Button>
      </form>

      <div className="mt-6 pt-5 border-t border-border/70 text-center">
        <p className="text-xs text-muted-foreground">
          Already registered for an account?{" "}
          <button
            type="button"
            onClick={() => setActive("login")}
            className="font-bold text-primary hover:underline ml-1"
          >
            Sign In Here
          </button>
        </p>
      </div>
    </div>
  );
}
