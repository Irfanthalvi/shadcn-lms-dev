import React from "react";
import { Navigate, useParams } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";

export default function StudentClassGuard({ children }) {
  const { classId } = useParams();
  const { isAdmin, userProfile } = useAuth();

  if (isAdmin) return children;

  const admittedClassId = userProfile?.classId;
  if (
    userProfile?.role !== "student" ||
    userProfile?.isApproved !== true ||
    !admittedClassId
  ) {
    return <Navigate to="/dashboard" replace />;
  }

  if (String(classId) !== String(admittedClassId)) {
    return <Navigate to={`/classes/${admittedClassId}/subjects`} replace />;
  }

  return children;
}
