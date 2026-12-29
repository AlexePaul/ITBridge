import { useApi } from "./useApi";
import type { CreateTeacherPayload, UpdateAccountPayload, User } from "~/types/user.types";

/** The accounts. Everybody signed in reads them, to pick a teacher; only an admin changes them. */
export const useUsersApi = () => {
  const api = useApi();

  const fetchUsers = async () => api<User[]>("/users");

  const createTeacher = async (body: CreateTeacherPayload) =>
    api<User>("/users", { method: "POST", body });

  const updateAccount = async (id: number, body: UpdateAccountPayload) =>
    api<User>(`/users/${id}`, { method: "PUT", body });

  const removeTeacher = async (id: number) => api<void>(`/users/${id}`, { method: "DELETE" });

  return { fetchUsers, createTeacher, updateAccount, removeTeacher };
};
