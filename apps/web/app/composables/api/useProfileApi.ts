import type { Profile } from "~/types/profile.types";
import { useApi } from "./useApi";
import { useTokenStore } from "~/stores/tokenStore";

export const useProfileApi = () => {
  const api = useApi();
  const tokenStore = useTokenStore();

  const fetchProfile = async (id: string | null = null) => {
    try {
      const data = await api<Profile[]>("/profiles", {
        method: "GET",
        headers: {
          Authorization: `Bearer ${tokenStore.accessToken}`,
        },
        query: {
          profileId: id,
        },
      });
      return data;
    } catch (err: any) {
      const errorMessage = err.message || "Failed to fetch profile";
      console.error(errorMessage);
      throw err;
    }
  };

  const createProfile = async (profileData: Partial<Profile>) => {
    try {
      const createdProfile = await api<Profile>("/profiles", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${tokenStore.accessToken}`,
        },
        body: profileData,
      });

      return createdProfile;
    } catch (err: any) {
      console.error("Failed to create profile:", err);
      throw err;
    }
  };

  const deleteProfile = async (profileId: string) => {
    try {
      await api<void>(`/profiles/${profileId}`, {
        method: "DELETE",
        headers: {
          Authorization: `Bearer ${tokenStore.accessToken}`,
        },
      });
    } catch (err: any) {
      const errorMessage = err.message || "Failed to delete profile";
      console.error(errorMessage);
      throw err;
    }
  };

  const updateProfile = async (profileData: Partial<Profile>, profileId: number) => {
    try {
      const updatedProfile = await api<Profile>(`/profiles/${profileId}`, {
        method: "PUT",
        headers: {
          Authorization: `Bearer ${tokenStore.accessToken}`,
        },
        body: profileData,
      });
      return updatedProfile;
    } catch (err: any) {
      const errorMessage = err.message || "Failed to update profile";
      console.error(errorMessage);
      throw err;
    }
  };

  /** Every family, for a picker. */
  const fetchFamilies = async (): Promise<Profile[]> =>
    api<Profile[]>("/profiles", {
      method: "GET",
      headers: { Authorization: `Bearer ${tokenStore.accessToken}` },
    });

  return {
    fetchFamilies,
    fetchProfile,
    createProfile,
    deleteProfile,
    updateProfile,
  };
};
