import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { usersApi } from '@/lib/api';
import { ErrorMessage, Loader } from '@/components/Loader';
import { getApiErrorMessage } from '@/lib/utils';
import type { User } from '@/types';

export function ProfilePage() {
  const queryClient = useQueryClient();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [profileMsg, setProfileMsg] = useState('');
  const [profileErr, setProfileErr] = useState('');

  const [businessName, setBusinessName] = useState('');
  const [phone, setPhone] = useState('');
  const [orgMsg, setOrgMsg] = useState('');
  const [orgErr, setOrgErr] = useState('');

  const {
    data: profile,
    isLoading,
    error,
  } = useQuery<User>({
    queryKey: ['me'],
    queryFn: async () => {
      const res = await usersApi.getMe();
      return res.data.data;
    },
  });

  useEffect(() => {
    if (profile) {
      setName(profile.name || '');
      setEmail(profile.email || '');
    }
  }, [profile]);

  const updateProfileMutation = useMutation({
    mutationFn: async () => {
      const res = await usersApi.updateMe({ name: name.trim(), email: email.trim() });
      return res.data.data;
    },
    onSuccess: () => {
      setProfileErr('');
      setProfileMsg('Profile updated successfully.');
      queryClient.invalidateQueries({ queryKey: ['me'] });
    },
    onError: (err) => {
      setProfileMsg('');
      setProfileErr(getApiErrorMessage(err, 'Failed to update profile.'));
    },
  });

  const applyOrganizerMutation = useMutation({
    mutationFn: async () => {
      const res = await usersApi.applyOrganizer({
        businessName: businessName.trim(),
        phone: phone.trim(),
      });
      return res.data.data;
    },
    onSuccess: () => {
      setOrgErr('');
      setOrgMsg('Application submitted. Awaiting admin approval.');
      queryClient.invalidateQueries({ queryKey: ['me'] });
    },
    onError: (err) => {
      setOrgMsg('');
      setOrgErr(getApiErrorMessage(err, 'Failed to submit organizer application.'));
    },
  });

  if (isLoading) return <Loader />;
  if (error || !profile) {
    return <ErrorMessage message={getApiErrorMessage(error, 'Failed to load profile.')} />;
  }

  const orgStatus = profile.organizerProfile?.status || 'none';

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Profile</h1>
        <p className="mt-0.5 text-sm text-gray-600">
          Manage your account details and organizer status
        </p>
      </div>

      {/* Account settings */}
      <section className="card space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-gray-900">Account Details</h2>
          <div className="flex gap-1.5">
            {profile.roles.map((role) => (
              <span
                key={role}
                className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-medium capitalize text-indigo-700"
              >
                {role}
              </span>
            ))}
          </div>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            updateProfileMutation.mutate();
          }}
          className="space-y-4"
        >
          <div>
            <label htmlFor="profile-name" className="label">
              Full Name
            </label>
            <input
              id="profile-name"
              type="text"
              required
              minLength={2}
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="input"
            />
          </div>
          <div>
            <label htmlFor="profile-email" className="label">
              Email
            </label>
            <input
              id="profile-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="input"
            />
          </div>

          {profileErr && <ErrorMessage message={profileErr} />}
          {profileMsg && (
            <div className="rounded-md border border-green-200 bg-green-50 p-3 text-sm text-green-700">
              {profileMsg}
            </div>
          )}

          <button
            type="submit"
            className="btn btn-primary"
            disabled={updateProfileMutation.isPending}
          >
            {updateProfileMutation.isPending ? 'Saving...' : 'Save Changes'}
          </button>
        </form>
      </section>

      {/* Organizer application */}
      <section className="card space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-gray-900">Organizer Status</h2>
          <span className="rounded-full bg-gray-100 px-2.5 py-0.5 text-xs font-medium capitalize text-gray-700">
            {orgStatus}
          </span>
        </div>

        {orgStatus === 'approved' ? (
          <p className="text-sm text-green-700">
            Your organizer account ({profile.organizerProfile?.businessName}) is approved.
          </p>
        ) : orgStatus === 'pending' ? (
          <p className="text-sm text-amber-700">
            Your organizer application for{' '}
            <span className="font-medium">{profile.organizerProfile?.businessName}</span> is
            currently awaiting admin approval.
          </p>
        ) : orgStatus === 'suspended' ? (
          <p className="text-sm text-red-700">
            Your organizer account is suspended. Please contact support.
          </p>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              applyOrganizerMutation.mutate();
            }}
            className="space-y-4"
          >
            <p className="text-sm text-gray-600">
              Want to host events and sell tickets on EventFlow? Apply to become an organizer.
            </p>
            <div>
              <label htmlFor="org-business" className="label">
                Business / Organization Name
              </label>
              <input
                id="org-business"
                type="text"
                required
                minLength={2}
                value={businessName}
                onChange={(e) => setBusinessName(e.target.value)}
                className="input"
                placeholder="Lagos Live Events Ltd"
              />
            </div>
            <div>
              <label htmlFor="org-phone" className="label">
                Phone Number
              </label>
              <input
                id="org-phone"
                type="tel"
                required
                minLength={5}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="input"
                placeholder="+2348012345678"
              />
            </div>

            {orgErr && <ErrorMessage message={orgErr} />}
            {orgMsg && (
              <div className="rounded-md border border-green-200 bg-green-50 p-3 text-sm text-green-700">
                {orgMsg}
              </div>
            )}

            <button
              type="submit"
              className="btn btn-primary"
              disabled={applyOrganizerMutation.isPending}
            >
              {applyOrganizerMutation.isPending ? 'Submitting...' : 'Apply as Organizer'}
            </button>
          </form>
        )}
      </section>
    </div>
  );
}

export default ProfilePage;
