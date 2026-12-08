import React, { useState, useEffect, useCallback } from 'react';
import {
  Home,
  FileText,
  Bookmark,
  MessageSquare,
  Bell,
  User,
  Settings,
  Briefcase,
  Rocket,
  Search,
  ChevronDown,
  GraduationCap,
  MapPin,
  Pencil,
  ArrowRight,
  ArrowLeft,
  Star,
  CheckCircle2,
  TrendingUp,
  Zap,
  ClipboardList,
  Clock,
  Eye,
  Calendar,
  Trophy,
  Check,
  Send,
  Video,
  Image as ImageIcon,
  Newspaper,
  X,
  UserPlus,
  UserCheck,
  RefreshCw,
} from 'lucide-react';
import './dashboard.css';
import PostActions from './PostActions';

const API_BASE_URL =
  import.meta.env.VITE_API_URL || 'http://localhost:8000';

const EMPTY_OPTIONS = {
  degrees: [],
  locations: [],
  roleGroups: [],
  workSetups: [],
};

const getUserId = (user) =>
  user?.id ?? user?.user_id ?? null;

const getCustomFlags = (profile, options) => {
  const allRoles = (options.roleGroups || []).flatMap(
    (g) => g.options || []
  );

  return {
    headline: Boolean(
      profile.headline &&
        options.degrees.length > 0 &&
        !options.degrees.includes(profile.headline)
    ),
    location: Boolean(
      profile.location &&
        options.locations.length > 0 &&
        !options.locations.includes(profile.location)
    ),
    targetRole: Boolean(
      profile.targetRole &&
        allRoles.length > 0 &&
        !allRoles.includes(profile.targetRole)
    ),
    workSetup: Boolean(
      profile.workSetup &&
        options.workSetups.length > 0 &&
        !options.workSetups.includes(profile.workSetup)
    ),
  };
};

export default function UserDashboard({ currentUser, onLogout }) {
  const currentUserId =
    getUserId(currentUser) ?? currentUser?.email ?? 'guest';

  const profileStorageKey = `hj_profile_${currentUserId}`;
  const postsStorageKey = 'hj_shared_posts_cache';

  const [profileData, setProfileData] = useState(() => {
    try {
      const saved = localStorage.getItem(profileStorageKey);
      if (saved) return JSON.parse(saved);
    } catch {
      // Ignore storage access errors
    }

    return {
      fullName: currentUser?.full_name || currentUser?.name || '',
      headline: currentUser?.headline || '',
      location: currentUser?.location || '',
      targetRole: currentUser?.target_role || '',
      workSetup: currentUser?.work_setup || '',
      skills: currentUser?.skills || '',
      bio: currentUser?.bio || '',
      completedSetup: Boolean(
        currentUser?.headline &&
          currentUser?.location &&
          currentUser?.skills
      ),
    };
  });

  const [isEditProfileOpen, setIsEditProfileOpen] = useState(false);
  const [draftProfile, setDraftProfile] = useState(profileData);
  const [isSavingProfile, setIsSavingProfile] = useState(false);

  const [profileOptions, setProfileOptions] = useState(EMPTY_OPTIONS);
  const [isLoadingOptions, setIsLoadingOptions] = useState(true);

  const [customFields, setCustomFields] = useState({
    headline: false,
    location: false,
    targetRole: false,
    workSetup: false,
  });

  const fullName =
    profileData.fullName.trim() || currentUser?.email || 'Member';

  const firstName = fullName.split(' ')[0] || 'Member';
  const initial = firstName.charAt(0).toUpperCase() || 'H';

  const [activeNav, setActiveNav] = useState('home');
  const [searchQuery, setSearchQuery] = useState('');

  const [jobs, setJobs] = useState([]);
  const [isLoadingJobs, setIsLoadingJobs] = useState(true);
  const [appliedJobIds, setAppliedJobIds] = useState([]);
  const [savedJobIds, setSavedJobIds] = useState([]);
  const [interviewsCount, setInterviewsCount] = useState(0);

  const [checklist, setChecklist] = useState([
    {
      id: 'profile',
      label: 'Complete Your Profile',
      done: Boolean(profileData.completedSetup),
    },
    { id: 'resume', label: 'Upload Resume', done: false },
    { id: 'cover', label: 'Add Cover Letter', done: false },
    { id: 'skill', label: 'Take Skill Assessment', done: false },
  ]);

  const [activities, setActivities] = useState([]);

  const [messages, setMessages] = useState([
    {
      sender: 'HeyJob',
      text: `Welcome${
        profileData.fullName.trim() ? `, ${firstName}` : ''
      }! Complete your profile questionnaire so we can tailor your experience.`,
      time: 'Just now',
    },
  ]);

  const [chatInput, setChatInput] = useState('');
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [toastMsg, setToastMsg] = useState('');

  // POSTS & FEED STATE

  const [posts, setPosts] = useState(() => {
    try {
      const saved = localStorage.getItem(postsStorageKey);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [isLoadingPosts, setIsLoadingPosts] = useState(true);
  const [isPostModalOpen, setIsPostModalOpen] = useState(false);
  const [postMode, setPostMode] = useState('post');
  const [postText, setPostText] = useState('');
  const [articleTitle, setArticleTitle] = useState('');
  const [mediaFile, setMediaFile] = useState(null);
  const [mediaPreview, setMediaPreview] = useState('');
  const [isSubmittingPost, setIsSubmittingPost] = useState(false);

  // CONNECTIONS & DIRECT MESSAGES STATE

  const [people, setPeople] = useState([]);
  const [connectedIds, setConnectedIds] = useState([]);
  const [isLoadingPeople, setIsLoadingPeople] = useState(true);
  const [isLoadingConnections, setIsLoadingConnections] = useState(true);

  const [selectedRecipient, setSelectedRecipient] = useState(null);
  const [directMessages, setDirectMessages] = useState({});
  const [isLoadingThread, setIsLoadingThread] = useState(false);
  const [isSendingMessage, setIsSendingMessage] = useState(false);

  const showToast = useCallback((msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 2500);
  }, []);

  const isConnectedTo = useCallback(
    (id) =>
      connectedIds.some(
        (connectedId) => String(connectedId) === String(id)
      ),
    [connectedIds]
  );

  // SAVE PROFILE LOCALLY

  useEffect(() => {
    try {
      localStorage.setItem(
        profileStorageKey,
        JSON.stringify(profileData)
      );
    } catch {
      // Ignore storage access errors
    }
  }, [profileStorageKey, profileData]);

  // SAVE POSTS LOCALLY

  useEffect(() => {
    try {
      localStorage.setItem(
        postsStorageKey,
        JSON.stringify(posts.slice(0, 50))
      );
    } catch {
      // Ignore storage access errors
    }
  }, [postsStorageKey, posts]);

  // UPDATE CHECKLIST

  useEffect(() => {
    setChecklist((prev) =>
      prev.map((item) =>
        item.id === 'profile'
          ? {
              ...item,
              done: Boolean(profileData.completedSetup),
            }
          : item
      )
    );
  }, [profileData.completedSetup]);

  // OPEN PROFILE SETUP IF INCOMPLETE

  useEffect(() => {
    if (!profileData.completedSetup && !isEditProfileOpen) {
      setDraftProfile(profileData);
      setCustomFields(getCustomFlags(profileData, profileOptions));
      setIsEditProfileOpen(true);
    }
  }, [
    profileData.completedSetup,
    isEditProfileOpen,
    profileData,
    profileOptions,
  ]);

  // LOAD PROFILE OPTIONS

  useEffect(() => {
    let active = true;

    setIsLoadingOptions(true);

    fetch(`${API_BASE_URL}/api/profile-options`, {
      credentials: 'include',
    })
      .then((res) => {
        if (!res.ok) throw new Error('Failed to load profile options');
        return res.json();
      })
      .then((data) => {
        if (!active) return;

        setProfileOptions({
          degrees: Array.isArray(data?.degrees)
            ? data.degrees
            : [],
          locations: Array.isArray(data?.locations)
            ? data.locations
            : [],
          roleGroups: Array.isArray(data?.roleGroups)
            ? data.roleGroups
            : [],
          workSetups: Array.isArray(data?.workSetups)
            ? data.workSetups
            : [],
        });
      })
      .catch(() => {
        if (active) setProfileOptions(EMPTY_OPTIONS);
      })
      .finally(() => {
        if (active) setIsLoadingOptions(false);
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!isLoadingOptions) {
      setCustomFields(
        getCustomFlags(draftProfile, profileOptions)
      );
    }
  }, [isLoadingOptions, profileOptions, draftProfile]);

  // LOAD JOBS

  useEffect(() => {
    let active = true;

    setIsLoadingJobs(true);

    fetch(`${API_BASE_URL}/api/jobs`, {
      credentials: 'include',
    })
      .then((res) => {
        if (!res.ok) throw new Error('Failed to load jobs');
        return res.json();
      })
      .then((data) => {
        if (!active) return;

        const list = Array.isArray(data)
          ? data
          : Array.isArray(data?.jobs)
          ? data.jobs
          : [];

        setJobs(list);
      })
      .catch(() => {
        if (active) setJobs([]);
      })
      .finally(() => {
        if (active) setIsLoadingJobs(false);
      });

    return () => {
      active = false;
    };
  }, []);

  // LOAD COMMUNITY POSTS

  const loadPosts = useCallback(async () => {
    setIsLoadingPosts(true);

    try {
      const res = await fetch(`${API_BASE_URL}/api/posts`, {
        credentials: 'include',
      });

      if (!res.ok) throw new Error('Failed to load posts');

      const data = await res.json();

      const list = Array.isArray(data)
        ? data
        : Array.isArray(data?.posts)
        ? data.posts
        : [];

      setPosts(list);
    } catch {
      // Retain cached posts if the endpoint is unavailable.
    } finally {
      setIsLoadingPosts(false);
    }
  }, []);

  useEffect(() => {
    loadPosts();
  }, [loadPosts]);

  // LOAD REAL USERS AND CONNECTIONS FROM BACKEND

  const loadNetworkData = useCallback(async () => {
    setIsLoadingPeople(true);
    setIsLoadingConnections(true);

    const [directoryResult, connectionsResult] =
      await Promise.allSettled([
        fetch(`${API_BASE_URL}/api/users/directory`, {
          credentials: 'include',
        }).then(async (res) => {
          if (!res.ok) {
            throw new Error('Failed to load user directory');
          }
          return res.json();
        }),

        fetch(`${API_BASE_URL}/api/connections`, {
          credentials: 'include',
        }).then(async (res) => {
          if (!res.ok) {
            throw new Error('Failed to load connections');
          }
          return res.json();
        }),
      ]);

    if (directoryResult.status === 'fulfilled') {
      const data = directoryResult.value;

      const usersList = Array.isArray(data)
        ? data
        : Array.isArray(data?.users)
        ? data.users
        : [];

      const filteredUsers = usersList.filter((person) => {
        const personId = getUserId(person);

        return (
          personId !== null &&
          String(personId) !== String(currentUserId)
        );
      });

      setPeople(filteredUsers);
    } else {
      setPeople([]);
      showToast('Unable to load the user directory.');
    }

    if (connectionsResult.status === 'fulfilled') {
      const data = connectionsResult.value;

      const rawConnections = Array.isArray(data)
        ? data
        : Array.isArray(data?.connectedIds)
        ? data.connectedIds
        : Array.isArray(data?.connections)
        ? data.connections
        : [];

      const ids = rawConnections
        .map((connection) => {
          if (
            typeof connection === 'number' ||
            typeof connection === 'string'
          ) {
            return connection;
          }

          return (
            connection.target_user_id ??
            connection.connected_user_id ??
            connection.user_id ??
            connection.id ??
            null
          );
        })
        .filter((id) => id !== null)
        .map(String);

      setConnectedIds(ids);
    } else {
      setConnectedIds([]);
    }

    setIsLoadingPeople(false);
    setIsLoadingConnections(false);
  }, [currentUserId, showToast]);

  useEffect(() => {
    loadNetworkData();
  }, [loadNetworkData]);

  // PROFILE HANDLERS

  const openEditProfile = () => {
    setDraftProfile(profileData);
    setCustomFields(
      getCustomFlags(profileData, profileOptions)
    );
    setIsEditProfileOpen(true);
    setProfileMenuOpen(false);
  };

  const handleDropdownChange = (field, value) => {
    if (value === '__other__') {
      setCustomFields((prev) => ({
        ...prev,
        [field]: true,
      }));

      setDraftProfile((prev) => ({
        ...prev,
        [field]: '',
      }));
    } else {
      setCustomFields((prev) => ({
        ...prev,
        [field]: false,
      }));

      setDraftProfile((prev) => ({
        ...prev,
        [field]: value,
      }));
    }
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();

    const cleanedName = draftProfile.fullName.trim();
    const cleanedHeadline = draftProfile.headline.trim();
    const cleanedLocation = draftProfile.location.trim();
    const cleanedSkills = draftProfile.skills.trim();

    if (
      !cleanedName ||
      !cleanedHeadline ||
      !cleanedLocation ||
      !cleanedSkills
    ) {
      showToast(
        'Please fill out Full Name, Degree/Headline, Location, and Skills.'
      );
      return;
    }

    const updated = {
      ...draftProfile,
      fullName: cleanedName,
      headline: cleanedHeadline,
      location: cleanedLocation,
      targetRole: draftProfile.targetRole.trim(),
      workSetup: draftProfile.workSetup.trim(),
      skills: cleanedSkills,
      bio: draftProfile.bio.trim(),
      completedSetup: true,
    };

    setIsSavingProfile(true);

    try {
      const res = await fetch(`${API_BASE_URL}/api/profile`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({
          full_name: updated.fullName,
          headline: updated.headline,
          location: updated.location,
          target_role: updated.targetRole,
          work_setup: updated.workSetup,
          skills: updated.skills,
          bio: updated.bio,
        }),
      });

      if (!res.ok) {
        throw new Error('Failed to save profile');
      }

      setProfileData(updated);
      setIsEditProfileOpen(false);

      setActivities((prev) => [
        {
          id: Date.now().toString(),
          title: 'Completed profile questionnaire',
          time: 'Just now',
          type: 'apply',
        },
        ...prev,
      ]);

      showToast('Profile information saved.');
    } catch (error) {
      console.error('Profile save error:', error);
      showToast('Unable to save profile. Please try again.');
    } finally {
      setIsSavingProfile(false);
    }
  };

  // POST COMPOSER HANDLERS

  const openPostComposer = (mode = 'post') => {
    setPostMode(mode);
    setIsPostModalOpen(true);
  };

  const handleMediaChange = (e) => {
    const file = e.target.files?.[0];

    if (!file) return;

    if (mediaPreview) {
      URL.revokeObjectURL(mediaPreview);
    }

    setMediaFile(file);
    setMediaPreview(URL.createObjectURL(file));
  };

  const handleCreatePost = async (e) => {
    e.preventDefault();

    if (
      !postText.trim() &&
      !mediaFile &&
      !articleTitle.trim()
    ) {
      showToast(
        'Write something or attach a photo/video before posting.'
      );
      return;
    }

    setIsSubmittingPost(true);

    const detectedMediaType = mediaFile
      ? mediaFile.type.startsWith('video/')
        ? 'video'
        : 'photo'
      : postMode === 'article'
      ? 'article'
      : 'none';

    const optimisticPost = {
      id: `post-${Date.now()}`,
      author_id: currentUserId,
      author_name: fullName,
      author_headline: profileData.headline || 'HeyJob Member',
      content: postText.trim(),
      article_title:
        postMode === 'article' ? articleTitle.trim() : '',
      media_type: detectedMediaType,
      media_url: mediaPreview || '',
      created_at: 'Just now',
    };

    setPosts((prev) => [optimisticPost, ...prev]);

    setActivities((prev) => [
      {
        id: Date.now().toString(),
        title: `Published a ${
          detectedMediaType === 'none'
            ? 'post'
            : detectedMediaType
        }`,
        time: 'Just now',
        type: 'apply',
      },
      ...prev,
    ]);

    setPostText('');
    setArticleTitle('');
    setMediaFile(null);
    setMediaPreview('');
    setIsPostModalOpen(false);

    showToast('Published to feed.');

    try {
      const formData = new FormData();

      formData.append('author_id', currentUserId);
      formData.append('author_name', fullName);
      formData.append(
        'author_headline',
        profileData.headline || ''
      );
      formData.append('content', optimisticPost.content);
      formData.append('media_type', optimisticPost.media_type);

      if (optimisticPost.article_title) {
        formData.append(
          'article_title',
          optimisticPost.article_title
        );
      }

      if (mediaFile) {
        formData.append('media', mediaFile);
      }

      const res = await fetch(`${API_BASE_URL}/api/posts`, {
        method: 'POST',
        credentials: 'include',
        body: formData,
      });

      if (res.ok) {
        await loadPosts();
      }
    } catch (error) {
      console.error('Post submission error:', error);
    } finally {
      setIsSubmittingPost(false);
    }
  };

  // CONNECT / DISCONNECT USERS

  const handleConnectUser = async (
    targetUserId,
    targetName = 'Member'
  ) => {
    if (!targetUserId) return;

    if (String(targetUserId) === String(currentUserId)) {
      showToast('You cannot connect with yourself.');
      return;
    }

    const alreadyConnected = isConnectedTo(targetUserId);

    try {
      const res = await fetch(`${API_BASE_URL}/api/connections`, {
        method: alreadyConnected ? 'DELETE' : 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({
          target_user_id: targetUserId,
        }),
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        throw new Error(
          data.message || data.error || 'Connection request failed'
        );
      }

      if (alreadyConnected) {
        setConnectedIds((prev) =>
          prev.filter(
            (id) => String(id) !== String(targetUserId)
          )
        );

        showToast(`Removed connection with ${targetName}`);
      } else {
        setConnectedIds((prev) => {
          if (
            prev.some(
              (id) => String(id) === String(targetUserId)
            )
          ) {
            return prev;
          }

          return [...prev, String(targetUserId)];
        });

        showToast(`Connected with ${targetName}`);
      }
    } catch (error) {
      console.error('Connection error:', error);
      showToast(
        error.message || 'Unable to update connection.'
      );
    }
  };

  // FORMAT BACKEND MESSAGE

  const formatMessage = (message) => {
    const senderId = message.sender_id ?? message.senderId;

    const isOwnMessage =
      senderId !== undefined &&
      String(senderId) === String(currentUserId);

    return {
      ...message,
      sender_id: senderId,
      sender: isOwnMessage
        ? 'You'
        : message.sender_name ||
          message.full_name ||
          message.sender ||
          'Member',
      text: message.text || message.message || '',
      time: message.created_at
        ? new Date(message.created_at).toLocaleString()
        : message.time || 'Just now',
    };
  };

  // OPEN A CONVERSATION

  const handleOpenMessageWith = async (person) => {
    const personId = getUserId(person);

    if (!personId) {
      showToast('Unable to identify this user.');
      return;
    }

    setSelectedRecipient(person);
    setActiveNav('messages');
    setIsLoadingThread(true);

    try {
      const res = await fetch(
        `${API_BASE_URL}/api/messages?withUserId=${encodeURIComponent(
          personId
        )}`,
        {
          credentials: 'include',
        }
      );

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        throw new Error(
          data.message || 'Failed to load conversation'
        );
      }

      const thread = Array.isArray(data)
        ? data
        : Array.isArray(data?.messages)
        ? data.messages
        : [];

      setDirectMessages((prev) => ({
        ...prev,
        [String(personId)]: thread.map(formatMessage),
      }));
    } catch (error) {
      console.error('Message loading error:', error);
      showToast('Unable to load messages.');
    } finally {
      setIsLoadingThread(false);
    }
  };

  // FILTER JOBS

  const filteredJobs = jobs.filter((job) => {
    if (!searchQuery.trim()) return true;

    const q = searchQuery.toLowerCase();

    return (
      (job.title || '').toLowerCase().includes(q) ||
      (job.company_name || '').toLowerCase().includes(q) ||
      (job.location || '').toLowerCase().includes(q) ||
      (job.job_type || '').toLowerCase().includes(q)
    );
  });

  // FILTER POSTS

  const filteredPosts = posts.filter((post) => {
    if (!searchQuery.trim()) return true;

    const q = searchQuery.toLowerCase();

    return (
      (post.author_name || '').toLowerCase().includes(q) ||
      (post.content || '').toLowerCase().includes(q) ||
      (post.article_title || '').toLowerCase().includes(q)
    );
  });

  // CHECKLIST HANDLER

  const handleToggleChecklist = (id) => {
    if (id === 'profile' && !profileData.completedSetup) {
      openEditProfile();
      return;
    }

    setChecklist((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;

        const nextDone = !item.done;

        showToast(
          nextDone
            ? `Completed: ${item.label}`
            : `Unchecked: ${item.label}`
        );

        return {
          ...item,
          done: nextDone,
        };
      })
    );
  };

  // SAVE JOB HANDLER

  const handleToggleSaveJob = (jobId, jobTitle) => {
    setSavedJobIds((prev) => {
      const exists = prev.some(
        (id) => String(id) === String(jobId)
      );

      showToast(
        exists
          ? `Removed ${jobTitle} from saved`
          : `Saved ${jobTitle}`
      );

      return exists
        ? prev.filter(
            (id) => String(id) !== String(jobId)
          )
        : [...prev, jobId];
    });
  };

  // APPLY JOB HANDLER

  const handleApplyJob = async (job) => {
    const jobId = job.job_id || job.id;

    if (!jobId) {
      showToast('Invalid job listing.');
      return;
    }

    if (
      appliedJobIds.some(
        (id) => String(id) === String(jobId)
      )
    ) {
      showToast(`Already applied to ${job.title}`);
      return;
    }

    try {
      const res = await fetch(`${API_BASE_URL}/api/applications`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({
          job_id: jobId,
          resume_url: '',
        }),
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        throw new Error(
          data.message || data.error || 'Application failed'
        );
      }

      setAppliedJobIds((prev) => [...prev, jobId]);

      setActivities((prev) => [
        {
          id: Date.now().toString(),
          title: `Applied to ${job.title}`,
          time: 'Just now',
          type: 'apply',
        },
        ...prev,
      ]);

      showToast(`Applied to ${job.title}`);
    } catch (error) {
      console.error('Job application error:', error);
      showToast(error.message || 'Unable to submit application.');
    }
  };

  // SEND DIRECT MESSAGE

  const handleSendMessage = async (e) => {
    e.preventDefault();

    const text = chatInput.trim();

    if (!text || isSendingMessage) return;

    if (selectedRecipient) {
      const recipientId = getUserId(selectedRecipient);

      if (!recipientId) {
        showToast('Unable to identify recipient.');
        return;
      }

      setIsSendingMessage(true);

      try {
        const res = await fetch(`${API_BASE_URL}/api/messages`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          credentials: 'include',
          body: JSON.stringify({
            recipient_id: recipientId,
            text,
          }),
        });

        const data = await res.json().catch(() => ({}));

        if (!res.ok) {
          throw new Error(
            data.message || data.error || 'Message could not be sent'
          );
        }

        const savedMessage = data.message || data;

        const formattedMessage = formatMessage({
          ...savedMessage,
          sender_id:
            savedMessage.sender_id ?? currentUserId,
          text: savedMessage.text || text,
          created_at:
            savedMessage.created_at || new Date().toISOString(),
        });

        setDirectMessages((prev) => ({
          ...prev,
          [String(recipientId)]: [
            ...(prev[String(recipientId)] || []),
            formattedMessage,
          ],
        }));

        setChatInput('');
      } catch (error) {
        console.error('Send message error:', error);
        showToast(error.message || 'Unable to send message.');
      } finally {
        setIsSendingMessage(false);
      }

      return;
    }

    setMessages((prev) => [
      ...prev,
      {
        sender: 'You',
        text,
        time: 'Just now',
      },
    ]);

    setChatInput('');
  };

  // DASHBOARD CALCULATIONS

  const completedTasks = checklist.filter(
    (c) => c.done
  ).length;

  const jobProgressPercent = Math.round(
    (completedTasks / checklist.length) * 100
  );

  const profileStrengthPercent = profileData.completedSetup
    ? Math.min(
        100,
        60 +
          (profileData.bio.trim() ? 20 : 0) +
          (profileData.targetRole.trim() ? 10 : 0) +
          (profileData.workSetup.trim() ? 10 : 0)
      )
    : 0;

  const ringCircumference = 2 * Math.PI * 34;

  const ringOffset =
    ringCircumference -
    (jobProgressPercent / 100) * ringCircumference;

  // NAVIGATION

  const navItems = [
    { id: 'home', label: 'Home', Icon: Home },
    {
      id: 'network',
      label: 'My Network',
      Icon: UserPlus,
      badge: connectedIds.length,
    },
    {
      id: 'applications',
      label: 'My Applications',
      Icon: FileText,
    },
    {
      id: 'saved',
      label: 'Saved Jobs',
      Icon: Bookmark,
    },
    {
      id: 'messages',
      label: 'Messages',
      Icon: MessageSquare,
      badge: messages.length,
    },
    {
      id: 'notifications',
      label: 'Notifications',
      Icon: Bell,
      badge: activities.length,
    },
    { id: 'profile', label: 'Profile', Icon: User },
    { id: 'settings', label: 'Settings', Icon: Settings },
  ];

  const bottomNavItems = [
    { id: 'home', label: 'Home', Icon: Home },
    { id: 'network', label: 'Network', Icon: UserPlus },
    { id: 'applications', label: 'Jobs', Icon: Briefcase },
    {
      id: 'saved',
      label: 'Saved',
      Icon: Bookmark,
      badge: savedJobIds.length,
    },
    { id: 'profile', label: 'Profile', Icon: User },
  ];

  const renderActivityIcon = (type) => {
    if (type === 'apply') {
      return <Briefcase size={14} strokeWidth={2} />;
    }

    if (type === 'view') {
      return <Eye size={14} strokeWidth={2} />;
    }

    return <Calendar size={14} strokeWidth={2} />;
  };

  const skillList = profileData.skills
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  const requiredFilledCount = [
    draftProfile.fullName.trim(),
    draftProfile.headline.trim(),
    draftProfile.location.trim(),
    draftProfile.skills.trim(),
  ].filter(Boolean).length;

  return (
    <div className="jl-shell">
      {toastMsg && <div className="jl-toast">{toastMsg}</div>}

      {/* LEFT SIDEBAR */}

      <aside className="jl-sidebar">
        <div
          className="jl-brand-block"
          onClick={() => setActiveNav('home')}
          role="button"
          tabIndex={0}
          onKeyDown={(e) =>
            e.key === 'Enter' && setActiveNav('home')
          }
        >
          <div className="jl-brand-row">
            <span className="jl-brand-box">
              <Briefcase size={16} strokeWidth={2.2} />
            </span>
            <span className="jl-brand-title">HeyJob</span>
          </div>

          <span className="jl-brand-tagline">
            Find. Apply. Grow.
          </span>
        </div>

        <nav className="jl-side-nav">
          {navItems.map(({ id, label, Icon, badge }) => (
            <button
              key={id}
              type="button"
              className={`jl-side-link ${
                activeNav === id ? 'active' : ''
              }`}
              onClick={() => setActiveNav(id)}
            >
              <span className="jl-side-link-left">
                <Icon
                  size={16}
                  strokeWidth={2}
                  className="jl-side-icon"
                />
                <span>{label}</span>
              </span>

              {badge > 0 && (
                <span className="jl-side-pill">{badge}</span>
              )}
            </button>
          ))}
        </nav>

        <div className="jl-sidebar-footer-card">
          <div className="jl-keep-going-badge">
            <Rocket size={15} strokeWidth={2.2} />
          </div>

          <h4>Profile &amp; Progress</h4>

          <p>
            {profileData.completedSetup
              ? 'Complete your remaining checklist items to boost readiness.'
              : 'Answer the profile questions to set up your account.'}
          </p>

          <div className="jl-mini-progress-track">
            <div
              className="jl-mini-progress-fill"
              style={{ width: `${jobProgressPercent}%` }}
            />
          </div>

          <span className="jl-mini-progress-label">
            {jobProgressPercent}%
          </span>
        </div>
      </aside>

      {/* MAIN AREA */}

      <div className="jl-main-col">
        <header className="jl-topbar">
          <button
            type="button"
            className="jl-mobile-avatar-btn"
            onClick={() => setProfileMenuOpen((o) => !o)}
            aria-label="Open account menu"
          >
            {initial}
          </button>

          <div className="jl-search-wrap">
            <Search
              size={15}
              strokeWidth={2}
              className="jl-search-glyph"
            />

            <input
              type="text"
              placeholder="Search jobs, companies, posts, or people..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>

          <div className="jl-topbar-actions">
            <button
              type="button"
              className="jl-mobile-msg-btn"
              onClick={() => {
                setProfileMenuOpen(false);
                setActiveNav('messages');
              }}
              aria-label="Messages"
              title="Messages"
            >
              <MessageSquare size={18} strokeWidth={2} />

              {messages.length > 0 && (
                <span className="jl-mobile-msg-badge">
                  {messages.length}
                </span>
              )}
            </button>

            <button
              type="button"
              className="jl-icon-notif"
              onClick={() => setActiveNav('notifications')}
              title="Notifications"
            >
              <Bell size={16} strokeWidth={2} />
              {activities.length > 0 && (
                <span className="jl-notif-dot" />
              )}
            </button>

            <div className="jl-user-menu-wrap">
              <button
                type="button"
                className="jl-user-chip"
                onClick={() => setProfileMenuOpen((o) => !o)}
              >
                <span className="jl-user-chip-avatar">
                  {initial}
                </span>

                <span>{firstName}</span>

                <ChevronDown
                  size={14}
                  strokeWidth={2}
                  className="jl-caret"
                />
              </button>

              {profileMenuOpen && (
                <div className="jl-user-dropdown">
                  <div className="jl-dropdown-meta">
                    <strong>{fullName}</strong>
                    <span>
                      {currentUser?.email || 'No email on file'}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={openEditProfile}
                  >
                    Edit Profile
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setProfileMenuOpen(false);
                      setActiveNav('profile');
                    }}
                  >
                    View Profile
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setProfileMenuOpen(false);
                      setActiveNav('settings');
                    }}
                  >
                    Settings
                  </button>

                  <button
                    type="button"
                    className="jl-logout-item"
                    onClick={onLogout}
                  >
                    Log Out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="jl-workspace" data-nav={activeNav}>
          {/* PROFILE COLUMN */}

          <section className="jl-profile-column">
            <div className="jl-card jl-profile-card">
              <div className="jl-big-avatar">{initial}</div>

              <h2 className="jl-member-name">{fullName}</h2>

              <p className="jl-member-role">
                <GraduationCap size={14} strokeWidth={2} />
                <span>
                  {profileData.headline || 'Headline not set yet'}
                </span>
              </p>

              <p className="jl-member-loc">
                <MapPin size={14} strokeWidth={2} />
                <span>
                  {profileData.location || 'Location not set yet'}
                </span>
              </p>

              <button
                type="button"
                className="jl-edit-profile-btn"
                onClick={openEditProfile}
              >
                <Pencil size={13} strokeWidth={2} />

                <span>
                  {profileData.completedSetup
                    ? 'Edit Profile'
                    : 'Complete Profile Info'}
                </span>
              </button>

              <div className="jl-strength-box">
                <div className="jl-strength-header">
                  <span>Profile Strength</span>
                  <strong>{profileStrengthPercent}%</strong>
                </div>

                <div className="jl-strength-track">
                  <div
                    className="jl-strength-fill"
                    style={{
                      width: `${profileStrengthPercent}%`,
                    }}
                  />
                </div>
              </div>
            </div>
          </section>

          {/* CENTER COLUMN */}

          <section className="jl-center-column">
            {/* HOME */}

            {activeNav === 'home' && (
              <>
                <div className="jl-welcome-banner">
                  <div className="jl-welcome-copy">
                    <h1>Welcome, {firstName}!</h1>

                    <p>
                      {profileData.targetRole
                        ? `Target role: ${profileData.targetRole}${
                            profileData.workSetup
                              ? ` • ${profileData.workSetup}`
                              : ''
                          }`
                        : 'Fill out your profile questions to personalize your dashboard.'}
                    </p>
                  </div>

                  <div
                    className="jl-banner-graphic"
                    aria-hidden="true"
                  >
                    <Briefcase size={24} strokeWidth={2} />
                  </div>
                </div>

                {/* POST COMPOSER */}

                <div className="jl-card jl-post-composer-card">
                  <div className="jl-composer-top">
                    <div className="jl-user-chip-avatar">
                      {initial}
                    </div>

                    <button
                      type="button"
                      className="jl-start-post-pill"
                      onClick={() => openPostComposer('post')}
                    >
                      Start a post
                    </button>
                  </div>

                  <div className="jl-composer-actions">
                    <button
                      type="button"
                      className="jl-composer-action-btn"
                      onClick={() => openPostComposer('video')}
                    >
                      <Video size={18} strokeWidth={2} />
                      <span>Video</span>
                    </button>

                    <button
                      type="button"
                      className="jl-composer-action-btn"
                      onClick={() => openPostComposer('photo')}
                    >
                      <ImageIcon size={18} strokeWidth={2} />
                      <span>Photo</span>
                    </button>

                    <button
                      type="button"
                      className="jl-composer-action-btn"
                      onClick={() => openPostComposer('article')}
                    >
                      <Newspaper size={18} strokeWidth={2} />
                      <span>Write article</span>
                    </button>
                  </div>
                </div>

                {/* COMMUNITY FEED */}

                <div className="jl-card jl-feed-card">
                  <div className="jl-card-head">
                    <div className="jl-card-head-title">
                      <TrendingUp
                        size={16}
                        strokeWidth={2}
                        className="jl-head-icon"
                      />
                      <h2>Community Feed</h2>
                    </div>

                    <button
                      type="button"
                      className="jl-see-all-btn"
                      onClick={loadPosts}
                    >
                      <RefreshCw size={13} strokeWidth={2} />
                      <span>Refresh</span>
                    </button>
                  </div>

                  {isLoadingPosts && filteredPosts.length === 0 ? (
                    <div className="jl-empty-state">
                      <p className="jl-empty-title">
                        Loading posts...
                      </p>
                    </div>
                  ) : filteredPosts.length === 0 ? (
                    <div className="jl-empty-state">
                      <p className="jl-empty-title">
                        No posts yet
                      </p>

                      <p className="jl-empty-desc">
                        Click &ldquo;Start a post&rdquo; above to share
                        an update, photo, video, or article with everyone.
                      </p>
                    </div>
                  ) : (
                    <div className="jl-feed-list">
                      {filteredPosts.map((post) => {
                        const authorName =
                          post.author_name || 'Member';

                        const authorInitial = authorName
                          .charAt(0)
                          .toUpperCase();

                        const isOwnPost =
                          String(post.author_id) ===
                          String(currentUserId);

                        const isConnected = isConnectedTo(
                          post.author_id
                        );

                        return (
                          <article
                            key={post.id}
                            className="jl-post-item"
                          >
                            <div className="jl-post-header">
                              <div className="jl-user-chip-avatar">
                                {authorInitial}
                              </div>

                              <div className="jl-post-author-meta">
                                <strong>{authorName}</strong>

                                <span>
                                  {post.author_headline ||
                                    'HeyJob Member'}
                                </span>

                                <small>
                                  {post.created_at || 'Recently'}
                                </small>
                              </div>

                              {!isOwnPost && post.author_id && (
                                <div className="jl-post-author-actions">
                                  <button
                                    type="button"
                                    className="jl-see-all-btn"
                                    onClick={() =>
                                      handleConnectUser(
                                        post.author_id,
                                        authorName
                                      )
                                    }
                                  >
                                    <span>
                                      {isConnected
                                        ? 'Connected'
                                        : 'Connect'}
                                    </span>
                                  </button>

                                  <button
                                    type="button"
                                    className="jl-see-all-btn"
                                    onClick={() =>
                                      handleOpenMessageWith({
                                        id: post.author_id,
                                        full_name: authorName,
                                        headline:
                                          post.author_headline,
                                      })
                                    }
                                  >
                                    <span>Message</span>
                                  </button>
                                </div>
                              )}
                            </div>

                            {post.article_title && (
                              <h3 className="jl-post-article-title">
                                {post.article_title}
                              </h3>
                            )}

                            {post.content && (
                              <p className="jl-post-body">
                                {post.content}
                              </p>
                            )}

                            {post.media_type === 'photo' &&
                              post.media_url && (
                                <img
                                  src={post.media_url}
                                  alt={
                                    post.article_title ||
                                    'Post attachment'
                                  }
                                  className="jl-post-media"
                                />
                              )}

                            {post.media_type === 'video' &&
                              post.media_url && (
                                <video
                                  src={post.media_url}
                                  controls
                                  className="jl-post-media"
                                />
                              )}

                            {/* REACTIONS / COMMENTS / SHARE */}
                            <PostActions
                              post={post}
                              currentUserId={currentUserId}
                              currentUserName={fullName}
                              currentInitial={initial}
                              onToast={showToast}
                            />
                          </article>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* DASHBOARD STATS */}

                <div className="jl-stats-strip">
                  <button
                    type="button"
                    className="jl-stat-card"
                    onClick={() =>
                      setActiveNav('applications')
                    }
                  >
                    <span className="jl-stat-icon green">
                      <Briefcase size={16} strokeWidth={2} />
                    </span>

                    <div className="jl-stat-text">
                      <strong>{appliedJobIds.length}</strong>
                      <span>Applications</span>
                    </div>

                    <ArrowRight
                      size={15}
                      strokeWidth={2}
                      className="jl-stat-arrow"
                    />
                  </button>

                  <button
                    type="button"
                    className="jl-stat-card"
                    onClick={() => setActiveNav('saved')}
                  >
                    <span className="jl-stat-icon amber">
                      <Star size={16} strokeWidth={2} />
                    </span>

                    <div className="jl-stat-text">
                      <strong>{savedJobIds.length}</strong>
                      <span>Saved Jobs</span>
                    </div>

                    <ArrowRight
                      size={15}
                      strokeWidth={2}
                      className="jl-stat-arrow"
                    />
                  </button>

                  <button
                    type="button"
                    className="jl-stat-card"
                    onClick={() =>
                      setActiveNav('applications')
                    }
                  >
                    <span className="jl-stat-icon mint">
                      <CheckCircle2 size={16} strokeWidth={2} />
                    </span>

                    <div className="jl-stat-text">
                      <strong>{interviewsCount}</strong>
                      <span>Interviews</span>
                    </div>

                    <ArrowRight
                      size={15}
                      strokeWidth={2}
                      className="jl-stat-arrow"
                    />
                  </button>
                </div>

                {/* RECOMMENDED JOBS */}

                <div className="jl-card jl-jobs-card">
                  <div className="jl-card-head">
                    <div className="jl-card-head-title">
                      <Briefcase
                        size={16}
                        strokeWidth={2}
                        className="jl-head-icon"
                      />
                      <h2>Recommended Jobs</h2>
                    </div>

                    <button
                      type="button"
                      className="jl-see-all-btn"
                      onClick={() =>
                        setActiveNav('applications')
                      }
                    >
                      <span>See all</span>
                      <ArrowRight size={13} strokeWidth={2} />
                    </button>
                  </div>

                  {isLoadingJobs ? (
                    <div className="jl-empty-state">
                      <span className="jl-empty-icon">
                        <Briefcase size={18} strokeWidth={2} />
                      </span>

                      <p className="jl-empty-title">
                        Loading job listings...
                      </p>

                      <p className="jl-empty-desc">
                        Fetching open positions from your backend.
                      </p>
                    </div>
                  ) : filteredJobs.length === 0 ? (
                    <div className="jl-empty-state">
                      <span className="jl-empty-icon">
                        <Briefcase size={18} strokeWidth={2} />
                      </span>

                      <p className="jl-empty-title">
                        No job listings available yet
                      </p>

                      <p className="jl-empty-desc">
                        Listings from your database will appear here
                        as soon as they are posted.
                      </p>
                    </div>
                  ) : (
                    <div className="jl-jobs-stack">
                      {filteredJobs.map((job, idx) => {
                        const jobId =
                          job.job_id || job.id || idx;

                        const isApplied =
                          appliedJobIds.some(
                            (id) =>
                              String(id) === String(jobId)
                          );

                        const isSaved =
                          savedJobIds.some(
                            (id) =>
                              String(id) === String(jobId)
                          );

                        return (
                          <div
                            key={jobId}
                            className="jl-job-item"
                          >
                            <div className="jl-job-left">
                              <div
                                className={`jl-company-mark tone-${
                                  idx % 3
                                }`}
                              >
                                {(job.company_name || 'J')
                                  .charAt(0)
                                  .toUpperCase()}
                              </div>

                              <div className="jl-job-details">
                                <h3>{job.title}</h3>

                                <div className="jl-company-name">
                                  {job.company_name}
                                </div>

                                <div className="jl-job-tags">
                                  {job.location && (
                                    <span className="jl-tag-pair">
                                      <MapPin
                                        size={12}
                                        strokeWidth={2}
                                      />
                                      <span>{job.location}</span>
                                    </span>
                                  )}

                                  {job.location && job.job_type && (
                                    <span>•</span>
                                  )}

                                  {job.job_type && (
                                    <span className="jl-tag-pair">
                                      <Clock
                                        size={12}
                                        strokeWidth={2}
                                      />
                                      <span>{job.job_type}</span>
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>

                            <div className="jl-job-right">
                              {job.salary_range && (
                                <span className="jl-pay-pill">
                                  {job.salary_range}
                                </span>
                              )}

                              <button
                                type="button"
                                className={`jl-save-btn ${
                                  isSaved ? 'saved' : ''
                                }`}
                                onClick={() =>
                                  handleToggleSaveJob(
                                    jobId,
                                    job.title
                                  )
                                }
                                title={
                                  isSaved ? 'Saved' : 'Save job'
                                }
                              >
                                <Star
                                  size={14}
                                  strokeWidth={2}
                                  fill={
                                    isSaved
                                      ? 'currentColor'
                                      : 'none'
                                  }
                                />
                              </button>

                              <button
                                type="button"
                                className={`jl-apply-cta ${
                                  isApplied ? 'applied' : ''
                                }`}
                                onClick={() =>
                                  handleApplyJob(job)
                                }
                              >
                                {isApplied ? (
                                  <span className="jl-btn-inline">
                                    <span>Applied</span>
                                    <Check
                                      size={13}
                                      strokeWidth={2.5}
                                    />
                                  </span>
                                ) : (
                                  'Apply Now'
                                )}
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* ENCOURAGEMENT */}

                <div className="jl-encouragement-banner">
                  <div className="jl-enc-left">
                    <span className="jl-trophy">
                      <Trophy size={20} strokeWidth={2} />
                    </span>

                    <div>
                      <h3>
                        {profileData.completedSetup
                          ? 'Your profile is set up!'
                          : 'Start with your profile'}
                      </h3>

                      <p>
                        {profileData.completedSetup
                          ? 'Review available roles or update your skills anytime.'
                          : 'Answer the profile questions so your info is saved to your account.'}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    className="jl-explore-btn"
                    onClick={
                      profileData.completedSetup
                        ? () => setActiveNav('applications')
                        : openEditProfile
                    }
                  >
                    <span>
                      {profileData.completedSetup
                        ? 'Explore Jobs'
                        : 'Answer Questions'}
                    </span>

                    <ArrowRight
                      size={14}
                      strokeWidth={2.2}
                    />
                  </button>
                </div>
              </>
            )}

            {/* NETWORK */}

            {activeNav === 'network' && (
              <div className="jl-card jl-panel-card">
                <div className="jl-card-head">
                  <h2>People You Can Connect With</h2>

                  <button
                    type="button"
                    className="jl-see-all-btn"
                    onClick={loadNetworkData}
                    disabled={isLoadingPeople}
                  >
                    <RefreshCw size={13} strokeWidth={2} />
                    <span>Refresh</span>
                  </button>
                </div>

                {isLoadingPeople || isLoadingConnections ? (
                  <div className="jl-empty-state">
                    <p className="jl-empty-title">
                      Loading people...
                    </p>
                  </div>
                ) : people.length === 0 ? (
                  <div className="jl-empty-state">
                    <span className="jl-empty-icon">
                      <UserPlus size={18} />
                    </span>

                    <p className="jl-empty-title">
                      No other users found
                    </p>

                    <p className="jl-empty-desc">
                      Other registered HeyJob users will appear here.
                    </p>
                  </div>
                ) : (
                  <div className="jl-jobs-stack">
                    {people.map((person, idx) => {
                      const pid = getUserId(person);

                      const pname =
                        person.full_name ||
                        person.name ||
                        'Member';

                      const isConnected = isConnectedTo(pid);

                      return (
                        <div
                          key={pid}
                          className="jl-job-item"
                        >
                          <div className="jl-job-left">
                            <div
                              className={`jl-company-mark tone-${
                                idx % 3
                              }`}
                            >
                              {pname.charAt(0).toUpperCase()}
                            </div>

                            <div className="jl-job-details">
                              <h3>{pname}</h3>

                              <div className="jl-company-name">
                                {person.headline ||
                                  person.target_role ||
                                  'HeyJob Member'}
                              </div>

                              {person.location && (
                                <div className="jl-job-tags">
                                  <span className="jl-tag-pair">
                                    <MapPin
                                      size={12}
                                      strokeWidth={2}
                                    />
                                    <span>{person.location}</span>
                                  </span>
                                </div>
                              )}
                            </div>
                          </div>

                          <div className="jl-job-right">
                            <button
                              type="button"
                              className={`jl-save-btn ${
                                isConnected ? 'saved' : ''
                              }`}
                              onClick={() =>
                                handleConnectUser(pid, pname)
                              }
                              title={
                                isConnected
                                  ? 'Disconnect'
                                  : 'Connect'
                              }
                            >
                              {isConnected ? (
                                <UserCheck
                                  size={14}
                                  strokeWidth={2}
                                />
                              ) : (
                                <UserPlus
                                  size={14}
                                  strokeWidth={2}
                                />
                              )}
                            </button>

                            <button
                              type="button"
                              className="jl-apply-cta"
                              onClick={() =>
                                handleOpenMessageWith(person)
                              }
                            >
                              Message
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* APPLICATIONS */}

            {activeNav === 'applications' && (
              <div className="jl-card jl-panel-card">
                <div className="jl-card-head">
                  <h2>My Applications &amp; Open Roles</h2>

                  <button
                    type="button"
                    className="jl-see-all-btn"
                    onClick={() => setActiveNav('home')}
                  >
                    <ArrowLeft size={13} strokeWidth={2} />
                    <span>Back to Home</span>
                  </button>
                </div>

                {filteredJobs.length === 0 ? (
                  <div className="jl-empty-state">
                    <span className="jl-empty-icon">
                      <FileText size={18} strokeWidth={2} />
                    </span>

                    <p className="jl-empty-title">
                      No job listings available yet
                    </p>

                    <p className="jl-empty-desc">
                      Once jobs are added to your system, you can
                      apply and track them here.
                    </p>
                  </div>
                ) : (
                  <div className="jl-jobs-stack">
                    {filteredJobs.map((job, idx) => {
                      const jobId =
                        job.job_id || job.id || idx;

                      const isApplied =
                        appliedJobIds.some(
                          (id) =>
                            String(id) === String(jobId)
                        );

                      return (
                        <div
                          key={jobId}
                          className="jl-job-item"
                        >
                          <div className="jl-job-left">
                            <div
                              className={`jl-company-mark tone-${
                                idx % 3
                              }`}
                            >
                              {(job.company_name || 'J')
                                .charAt(0)
                                .toUpperCase()}
                            </div>

                            <div className="jl-job-details">
                              <h3>{job.title}</h3>

                              <div className="jl-company-name">
                                {job.company_name}
                              </div>
                            </div>
                          </div>

                          <div className="jl-job-right">
                            <button
                              type="button"
                              className={`jl-apply-cta ${
                                isApplied ? 'applied' : ''
                              }`}
                              onClick={() =>
                                handleApplyJob(job)
                              }
                            >
                              {isApplied ? 'Applied' : 'Apply Now'}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* SAVED JOBS */}

            {activeNav === 'saved' && (
              <div className="jl-card jl-panel-card">
                <div className="jl-card-head">
                  <h2>Saved Jobs</h2>

                  <button
                    type="button"
                    className="jl-see-all-btn"
                    onClick={() => setActiveNav('home')}
                  >
                    <ArrowLeft size={13} strokeWidth={2} />
                    <span>Back to Home</span>
                  </button>
                </div>

                {savedJobIds.length === 0 ? (
                  <div className="jl-empty-state">
                    <p className="jl-empty-title">
                      No saved jobs yet
                    </p>

                    <p className="jl-empty-desc">
                      Star any job listing to save it here for later.
                    </p>
                  </div>
                ) : (
                  <div className="jl-jobs-stack">
                    {jobs
                      .filter((job, idx) =>
                        savedJobIds.some(
                          (id) =>
                            String(id) ===
                            String(job.job_id || job.id || idx)
                        )
                      )
                      .map((job, idx) => {
                        const jobId =
                          job.job_id || job.id || idx;

                        return (
                          <div
                            key={jobId}
                            className="jl-job-item"
                          >
                            <div>
                              <h3>{job.title}</h3>

                              <div className="jl-company-name">
                                {job.company_name}
                              </div>
                            </div>

                            <button
                              type="button"
                              className="jl-apply-cta"
                              onClick={() =>
                                handleApplyJob(job)
                              }
                            >
                              Apply Now
                            </button>
                          </div>
                        );
                      })}
                  </div>
                )}
              </div>
            )}

            {/* MESSAGES */}

            {activeNav === 'messages' && (
              <div className="jl-card jl-panel-card">
                <div className="jl-card-head">
                  <h2>
                    {selectedRecipient
                      ? `Chat with ${
                          selectedRecipient.full_name ||
                          selectedRecipient.name ||
                          'Member'
                        }`
                      : 'Messages & Connections'}
                  </h2>

                  <button
                    type="button"
                    className="jl-see-all-btn"
                    onClick={() =>
                      selectedRecipient
                        ? setSelectedRecipient(null)
                        : setActiveNav('home')
                    }
                  >
                    <ArrowLeft size={13} strokeWidth={2} />

                    <span>
                      {selectedRecipient
                        ? 'All Chats'
                        : 'Back to Home'}
                    </span>
                  </button>
                </div>

                {!selectedRecipient ? (
                  isLoadingPeople ? (
                    <div className="jl-empty-state">
                      <p className="jl-empty-title">
                        Loading conversations...
                      </p>
                    </div>
                  ) : people.length === 0 ? (
                    <div className="jl-empty-state">
                      <span className="jl-empty-icon">
                        <MessageSquare size={18} />
                      </span>

                      <p className="jl-empty-title">
                        No conversations yet
                      </p>

                      <p className="jl-empty-desc">
                        Visit My Network to find other registered users
                        and start a conversation.
                      </p>

                      <button
                        type="button"
                        className="jl-apply-cta"
                        onClick={() => setActiveNav('network')}
                      >
                        Find People
                      </button>
                    </div>
                  ) : (
                    <div className="jl-jobs-stack">
                      {people.map((person, idx) => {
                        const pid = getUserId(person);

                        const pname =
                          person.full_name ||
                          person.name ||
                          'Member';

                        const thread =
                          directMessages[String(pid)] || [];

                        const lastMsg =
                          thread[thread.length - 1];

                        return (
                          <div
                            key={pid}
                            className="jl-job-item"
                          >
                            <div className="jl-job-left">
                              <div
                                className={`jl-company-mark tone-${
                                  idx % 3
                                }`}
                              >
                                {pname.charAt(0).toUpperCase()}
                              </div>

                              <div className="jl-job-details">
                                <h3>{pname}</h3>

                                <p className="jl-empty-desc">
                                  {lastMsg
                                    ? lastMsg.text
                                    : person.headline ||
                                      'Start a conversation'}
                                </p>
                              </div>
                            </div>

                            <button
                              type="button"
                              className="jl-apply-cta"
                              onClick={() =>
                                handleOpenMessageWith(person)
                              }
                            >
                              Open Chat
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )
                ) : (
                  <div className="jl-chat-box">
                    <div className="jl-chat-thread">
                      {isLoadingThread ? (
                        <div className="jl-empty-state">
                          <p className="jl-empty-title">
                            Loading messages...
                          </p>
                        </div>
                      ) : (
                        <>
                          {(
                            directMessages[
                              String(getUserId(selectedRecipient))
                            ] || []
                          ).length === 0 ? (
                            <div className="jl-empty-state">
                              <p className="jl-empty-title">
                                No messages yet
                              </p>

                              <p className="jl-empty-desc">
                                Send a message to start the conversation.
                              </p>
                            </div>
                          ) : (
                            (
                              directMessages[
                                String(getUserId(selectedRecipient))
                              ] || []
                            ).map((m, idx) => (
                              <div
                                key={m.message_id || m.id || idx}
                                className={`jl-chat-msg ${
                                  m.sender === 'You'
                                    ? 'own-message'
                                    : ''
                                }`}
                              >
                                <strong>{m.sender}</strong>
                                <p>{m.text}</p>
                                <small>{m.time}</small>
                              </div>
                            ))
                          )}
                        </>
                      )}
                    </div>
                  </div>
                )}

                <form
                  onSubmit={handleSendMessage}
                  className="jl-chat-form"
                >
                  <input
                    type="text"
                    placeholder={
                      selectedRecipient
                        ? `Message ${
                            selectedRecipient.full_name ||
                            selectedRecipient.name ||
                            'Member'
                          }...`
                        : 'Type a message...'
                    }
                    value={chatInput}
                    onChange={(e) =>
                      setChatInput(e.target.value)
                    }
                    disabled={!selectedRecipient || isSendingMessage}
                  />

                  <button
                    type="submit"
                    className="jl-apply-cta"
                    disabled={!selectedRecipient || isSendingMessage}
                  >
                    {isSendingMessage ? (
                      'Sending...'
                    ) : (
                      <Send size={14} strokeWidth={2} />
                    )}
                  </button>
                </form>
              </div>
            )}

            {/* NOTIFICATIONS */}

            {activeNav === 'notifications' && (
              <div className="jl-card jl-panel-card">
                <div className="jl-card-head">
                  <h2>Notifications</h2>

                  <button
                    type="button"
                    className="jl-see-all-btn"
                    onClick={() => setActiveNav('home')}
                  >
                    <ArrowLeft size={13} strokeWidth={2} />
                    <span>Back to Home</span>
                  </button>
                </div>

                {activities.length === 0 ? (
                  <p className="jl-empty-desc">
                    No notifications yet.
                  </p>
                ) : (
                  <div className="jl-activity-list">
                    {activities.map((act) => (
                      <div
                        key={act.id}
                        className="jl-activity-item"
                      >
                        <span className="jl-activity-icon">
                          {renderActivityIcon(act.type)}
                        </span>

                        <div>
                          <p>{act.title}</p>
                          <small>{act.time}</small>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* PROFILE */}

            {activeNav === 'profile' && (
              <div className="jl-card jl-panel-card">
                <div className="jl-card-head">
                  <h2>My Profile</h2>

                  <button
                    type="button"
                    className="jl-apply-cta"
                    onClick={openEditProfile}
                  >
                    Edit Profile
                  </button>
                </div>

                <p>
                  <strong>Name:</strong> {fullName}
                </p>

                <p>
                  <strong>Headline:</strong>{' '}
                  {profileData.headline || 'Not set'}
                </p>

                <p>
                  <strong>Location:</strong>{' '}
                  {profileData.location || 'Not set'}
                </p>

                <p>
                  <strong>Target Role:</strong>{' '}
                  {profileData.targetRole || 'Not set'}
                </p>

                <p>
                  <strong>Work Setup:</strong>{' '}
                  {profileData.workSetup || 'Not set'}
                </p>

                <p>
                  <strong>Bio:</strong>{' '}
                  {profileData.bio || 'Not set'}
                </p>

                <div className="jl-skills-wrap">
                  {skillList.map((skill) => (
                    <span
                      key={skill}
                      className="jl-skill-chip"
                    >
                      {skill}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* SETTINGS */}

            {activeNav === 'settings' && (
              <div className="jl-card jl-panel-card">
                <div className="jl-card-head">
                  <h2>Account Settings</h2>

                  <button
                    type="button"
                    className="jl-see-all-btn"
                    onClick={() => setActiveNav('home')}
                  >
                    <ArrowLeft size={13} strokeWidth={2} />
                    <span>Back to Home</span>
                  </button>
                </div>

                <p>
                  Signed in as {currentUser?.email || fullName}
                </p>

                <button
                  type="button"
                  className="jl-apply-cta"
                  onClick={onLogout}
                >
                  Log Out
                </button>
              </div>
            )}
          </section>

          {/* RIGHT COLUMN */}

          <aside className="jl-right-column">
            <div className="jl-card jl-progress-card">
              <div className="jl-card-head">
                <div className="jl-card-head-title">
                  <TrendingUp
                    size={16}
                    strokeWidth={2}
                    className="jl-head-icon"
                  />
                  <h2>Job Search Progress</h2>
                </div>

                <Zap
                  size={15}
                  strokeWidth={2}
                  className="jl-zap-icon"
                />
              </div>

              <div className="jl-ring-wrap">
                <svg className="jl-ring-svg" viewBox="0 0 84 84">
                  <circle
                    className="jl-ring-track"
                    cx="42"
                    cy="42"
                    r="34"
                    strokeWidth="7"
                    fill="none"
                  />

                  <circle
                    className="jl-ring-fill"
                    cx="42"
                    cy="42"
                    r="34"
                    strokeWidth="7"
                    fill="none"
                    strokeDasharray={ringCircumference}
                    strokeDashoffset={ringOffset}
                    strokeLinecap="round"
                    transform="rotate(-90 42 42)"
                  />
                </svg>

                <div className="jl-ring-center">
                  <strong>{jobProgressPercent}%</strong>

                  <span>
                    {completedTasks} of {checklist.length} tasks
                  </span>
                </div>
              </div>

              <div className="jl-checklist">
                {checklist.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className={`jl-check-row ${
                      item.done ? 'done' : ''
                    }`}
                    onClick={() =>
                      handleToggleChecklist(item.id)
                    }
                  >
                    <span className="jl-check-box">
                      {item.done && (
                        <Check
                          size={12}
                          strokeWidth={2.5}
                        />
                      )}
                    </span>

                    <span>{item.label}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="jl-card jl-activity-card">
              <div className="jl-card-head">
                <div className="jl-card-head-title">
                  <ClipboardList
                    size={16}
                    strokeWidth={2}
                    className="jl-head-icon"
                  />
                  <h2>Recent Activity</h2>
                </div>
              </div>

              {activities.length === 0 ? (
                <div className="jl-empty-state compact">
                  <span className="jl-empty-icon">
                    <ClipboardList
                      size={16}
                      strokeWidth={2}
                    />
                  </span>

                  <p className="jl-empty-title">
                    No recent activity yet
                  </p>

                  <p className="jl-empty-desc">
                    Your posts, profile updates, and job actions
                    will show up here.
                  </p>
                </div>
              ) : (
                <div className="jl-activity-list">
                  {activities.slice(0, 6).map((act) => (
                    <div
                      key={act.id}
                      className="jl-activity-item"
                    >
                      <span className="jl-activity-icon">
                        {renderActivityIcon(act.type)}
                      </span>

                      <div>
                        <p>{act.title}</p>
                        <small>{act.time}</small>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </aside>
        </main>

        {/* MOBILE BOTTOM NAVIGATION */}

        <nav
          className="jl-bottom-nav"
          aria-label="Mobile navigation"
        >
          {bottomNavItems.map(
            ({ id, label, Icon, badge }) => (
              <button
                key={id}
                type="button"
                className={`jl-bottom-btn ${
                  activeNav === id ? 'active' : ''
                }`}
                onClick={() => setActiveNav(id)}
              >
                <span className="jl-bottom-icon-wrap">
                  <Icon size={18} strokeWidth={2} />

                  {badge > 0 && (
                    <span className="jl-bottom-badge">
                      {badge}
                    </span>
                  )}
                </span>

                <span>{label}</span>
              </button>
            )
          )}
        </nav>
      </div>

      {/* CREATE POST MODAL */}

      {isPostModalOpen && (
        <div
          className="jl-modal-backdrop"
          onClick={() => setIsPostModalOpen(false)}
        >
          <div
            className="jl-modal-card"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="jl-modal-head">
              <h3>Create a post</h3>

              <button
                type="button"
                className="jl-see-all-btn"
                onClick={() => setIsPostModalOpen(false)}
                aria-label="Close composer"
              >
                <X size={18} />
              </button>
            </div>

            <form
              onSubmit={handleCreatePost}
              className="jl-post-form"
            >
              {postMode === 'article' && (
                <input
                  type="text"
                  placeholder="Article headline..."
                  value={articleTitle}
                  onChange={(e) =>
                    setArticleTitle(e.target.value)
                  }
                />
              )}

              <textarea
                rows={4}
                placeholder={`What do you want to talk about, ${firstName}?`}
                value={postText}
                onChange={(e) =>
                  setPostText(e.target.value)
                }
              />

              {(postMode === 'photo' ||
                postMode === 'video' ||
                mediaPreview) && (
                <div className="jl-media-upload-box">
                  <input
                    type="file"
                    accept={
                      postMode === 'video'
                        ? 'video/*'
                        : 'image/*,video/*'
                    }
                    onChange={handleMediaChange}
                  />

                  {mediaPreview &&
                    (mediaFile?.type?.startsWith('video/') ||
                    postMode === 'video' ? (
                      <video
                        src={mediaPreview}
                        controls
                        className="jl-post-media"
                      />
                    ) : (
                      <img
                        src={mediaPreview}
                        alt="Preview"
                        className="jl-post-media"
                      />
                    ))}
                </div>
              )}

              <div className="jl-modal-footer">
                <div className="jl-composer-mini-tools">
                  <button
                    type="button"
                    className="jl-see-all-btn"
                    onClick={() => setPostMode('photo')}
                    title="Photo"
                  >
                    <ImageIcon size={18} />
                  </button>

                  <button
                    type="button"
                    className="jl-see-all-btn"
                    onClick={() => setPostMode('video')}
                    title="Video"
                  >
                    <Video size={18} />
                  </button>

                  <button
                    type="button"
                    className="jl-see-all-btn"
                    onClick={() => setPostMode('article')}
                    title="Article"
                  >
                    <Newspaper size={18} />
                  </button>
                </div>

                <button
                  type="submit"
                  className="jl-apply-cta"
                  disabled={isSubmittingPost}
                >
                  {isSubmittingPost ? 'Posting...' : 'Post'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* EDIT PROFILE MODAL */}

      {isEditProfileOpen && (
        <div
          className="jl-modal-backdrop"
          onClick={() =>
            profileData.completedSetup &&
            setIsEditProfileOpen(false)
          }
        >
          <div
            className="jl-modal-card"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="jl-modal-head">
              <h3>
                {profileData.completedSetup
                  ? 'Edit Profile'
                  : 'Complete Your Profile'}
              </h3>

              <span className="jl-modal-counter">
                {requiredFilledCount}/4 required
              </span>
            </div>

            <form
              onSubmit={handleSaveProfile}
              className="jl-profile-form"
            >
              <label>
                Full Name *

                <input
                  type="text"
                  value={draftProfile.fullName}
                  onChange={(e) =>
                    setDraftProfile((prev) => ({
                      ...prev,
                      fullName: e.target.value,
                    }))
                  }
                  placeholder="Enter your full name"
                />
              </label>

              <label>
                Degree / Headline *

                {!customFields.headline &&
                profileOptions.degrees.length > 0 ? (
                  <select
                    value={draftProfile.headline}
                    onChange={(e) =>
                      handleDropdownChange(
                        'headline',
                        e.target.value
                      )
                    }
                  >
                    <option value="">
                      Select degree or headline
                    </option>

                    {profileOptions.degrees.map((deg) => (
                      <option key={deg} value={deg}>
                        {deg}
                      </option>
                    ))}

                    <option value="__other__">Other...</option>
                  </select>
                ) : (
                  <input
                    type="text"
                    value={draftProfile.headline}
                    onChange={(e) =>
                      setDraftProfile((prev) => ({
                        ...prev,
                        headline: e.target.value,
                      }))
                    }
                    placeholder="e.g. BS Computer Science Student"
                  />
                )}
              </label>

              <label>
                Location *

                {!customFields.location &&
                profileOptions.locations.length > 0 ? (
                  <select
                    value={draftProfile.location}
                    onChange={(e) =>
                      handleDropdownChange(
                        'location',
                        e.target.value
                      )
                    }
                  >
                    <option value="">Select location</option>

                    {profileOptions.locations.map((loc) => (
                      <option key={loc} value={loc}>
                        {loc}
                      </option>
                    ))}

                    <option value="__other__">Other...</option>
                  </select>
                ) : (
                  <input
                    type="text"
                    value={draftProfile.location}
                    onChange={(e) =>
                      setDraftProfile((prev) => ({
                        ...prev,
                        location: e.target.value,
                      }))
                    }
                    placeholder="e.g. Cavite, Philippines"
                  />
                )}
              </label>

              <label>
                Target Role

                <input
                  type="text"
                  value={draftProfile.targetRole}
                  onChange={(e) =>
                    setDraftProfile((prev) => ({
                      ...prev,
                      targetRole: e.target.value,
                    }))
                  }
                  placeholder="e.g. Full-Stack Developer"
                />
              </label>

              <label>
                Work Setup

                <input
                  type="text"
                  value={draftProfile.workSetup}
                  onChange={(e) =>
                    setDraftProfile((prev) => ({
                      ...prev,
                      workSetup: e.target.value,
                    }))
                  }
                  placeholder="e.g. Hybrid, Remote, On-site"
                />
              </label>

              <label>
                Skills (comma-separated) *

                <input
                  type="text"
                  value={draftProfile.skills}
                  onChange={(e) =>
                    setDraftProfile((prev) => ({
                      ...prev,
                      skills: e.target.value,
                    }))
                  }
                  placeholder="React, Node.js, PostgreSQL, C#"
                />
              </label>

              <label>
                Bio

                <textarea
                  rows={3}
                  value={draftProfile.bio}
                  onChange={(e) =>
                    setDraftProfile((prev) => ({
                      ...prev,
                      bio: e.target.value,
                    }))
                  }
                  placeholder="Tell others a bit about yourself..."
                />
              </label>

              <div className="jl-modal-footer">
                {profileData.completedSetup && (
                  <button
                    type="button"
                    className="jl-see-all-btn"
                    onClick={() =>
                      setIsEditProfileOpen(false)
                    }
                  >
                    Cancel
                  </button>
                )}

                <button
                  type="submit"
                  className="jl-apply-cta"
                  disabled={isSavingProfile}
                >
                  {isSavingProfile
                    ? 'Saving...'
                    : 'Save Profile'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}