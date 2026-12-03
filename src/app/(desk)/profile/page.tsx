"use client";

import { clientPage } from "@/lib/data/client-page";
import { superAdminApi } from "@/features/super-admin/api";
import { PageHeader } from "@/features/super-admin/components/common/layout-parts";
import { ProfileSkeleton } from "@/features/super-admin/components/common/skeletons";
import { ChangePasswordForm, ProfileDetailsForm } from "@/features/super-admin/components/profile/profile-forms";
import { TwoStepCard } from "@/features/super-admin/components/profile/two-step-card";
import { COPY } from "@/features/super-admin/constants/copy";

/**
 * "My profile" for everyone on the rental desk (Org Admin, Sales, Workshop, Finance).
 * Same account endpoints (/auth/me) and forms as the Super Admin profile.
 */
async function MyProfilePage() {
  const profile = await superAdminApi.getProfile();
  return (
    <>
      <PageHeader eyebrow={COPY.profile.deskEyebrow} title={COPY.profile.title} description={COPY.profile.deskDescription} />
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="grid content-start gap-6">
          <ProfileDetailsForm profile={profile} />
          <ChangePasswordForm />
        </div>
        <div className="grid content-start gap-6">
          <TwoStepCard enabled={profile.mfaEnabled} />
        </div>
      </div>
    </>
  );
}

/** Loads in the browser: every backend call goes straight from the browser to the API. */
export default clientPage(MyProfilePage, { fallback: <ProfileSkeleton /> });
