import React, { useState, useEffect } from 'react';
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
  Upload,
  ClipboardList,
  Clock,
  Eye,
  Calendar,
  Trophy,
  Check,
  Send,
} from 'lucide-react';
import './dashboard.css';

const API_BASE_URL =
  import.meta.env.VITE_API_URL || 'http://localhost:8000';

const EMPTY_OPTIONS = {
  degrees: [],
  locations: [],
  roleGroups: [],
  workSetups: [],
};

const getCustomFlags = (profile, options) => {
  const allRoles = (options.roleGroups || []).flatMap((g) => g.options);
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
  const userKey =
    currentUser?.id || currentUser?.user_id || currentUser?.email || 'guest';
  const profileStorageKey = `hj_profile_${userKey}`;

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
        currentUser?.headline && currentUser?.location && currentUser?.skills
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

  const fullName = profileData.fullName.trim() || currentUser?.email || 'Member';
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

  const showToast = (msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 2500);
  };

  useEffect(() => {
    try {
      localStorage.setItem(profileStorageKey, JSON.stringify(profileData));
    } catch {
      // Ignore storage access errors
    }
  }, [profileStorageKey, profileData]);

  useEffect(() => {
    setChecklist((prev) =>
      prev.map((item) =>
        item.id === 'profile'
          ? { ...item, done: Boolean(profileData.completedSetup) }
          : item
      )
    );
  }, [profileData.completedSetup]);

  useEffect(() => {
    if (!profileData.completedSetup && !isEditProfileOpen) {
      setDraftProfile(profileData);
      setCustomFields(getCustomFlags(profileData, profileOptions));
      setIsEditProfileOpen(true);
    }
  }, [profileData.completedSetup]);

  useEffect(() => {
    let active = true;
    setIsLoadingOptions(true);

    fetch(`${API_BASE_URL}/api/profile-options`, { credentials: 'include' })
      .then((res) => (res.ok ? res.json() : Promise.reject()))
      .then((data) => {
        if (!active) return;
        setProfileOptions({
          degrees: Array.isArray(data?.degrees) ? data.degrees : [],
          locations: Array.isArray(data?.locations) ? data.locations : [],
          roleGroups: Array.isArray(data?.roleGroups) ? data.roleGroups : [],
          workSetups: Array.isArray(data?.workSetups) ? data.workSetups : [],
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
      setCustomFields(getCustomFlags(draftProfile, profileOptions));
    }
  }, [isLoadingOptions, profileOptions]);

  useEffect(() => {
    let active = true;
    setIsLoadingJobs(true);

    fetch(`${API_BASE_URL}/api/jobs`, { credentials: 'include' })
      .then((res) => (res.ok ? res.json() : Promise.reject()))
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

  const openEditProfile = () => {
    setDraftProfile(profileData);
    setCustomFields(getCustomFlags(profileData, profileOptions));
    setIsEditProfileOpen(true);
    setProfileMenuOpen(false);
  };

  const handleDropdownChange = (field, value) => {
    if (value === '__other__') {
      setCustomFields((prev) => ({ ...prev, [field]: true }));
      setDraftProfile((prev) => ({ ...prev, [field]: '' }));
    } else {
      setCustomFields((prev) => ({ ...prev, [field]: false }));
      setDraftProfile((prev) => ({ ...prev, [field]: value }));
    }
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    const cleanedName = draftProfile.fullName.trim();
    const cleanedHeadline = draftProfile.headline.trim();
    const cleanedLocation = draftProfile.location.trim();
    const cleanedSkills = draftProfile.skills.trim();

    if (!cleanedName || !cleanedHeadline || !cleanedLocation || !cleanedSkills) {
      showToast('Please fill out Full Name, Degree/Headline, Location, and Skills.');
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

    try {
      await fetch(`${API_BASE_URL}/api/profile`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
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
    } catch {
      // Saved locally even if backend route is not yet configured
    } finally {
      setIsSavingProfile(false);
    }
  };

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

  const handleToggleChecklist = (id) => {
    if (id === 'profile' && !profileData.completedSetup) {
      openEditProfile();
      return;
    }

    setChecklist((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;
        const nextDone = !item.done;
        showToast(nextDone ? `Completed: ${item.label}` : `Unchecked: ${item.label}`);
        return { ...item, done: nextDone };
      })
    );
  };

  const handleToggleSaveJob = (jobId, jobTitle) => {
    setSavedJobIds((prev) => {
      const exists = prev.includes(jobId);
      showToast(exists ? `Removed ${jobTitle} from saved` : `Saved ${jobTitle}`);
      return exists ? prev.filter((id) => id !== jobId) : [...prev, jobId];
    });
  };

  const handleApplyJob = async (job) => {
    const jobId = job.job_id || job.id || job.title;
    if (appliedJobIds.includes(jobId)) {
      showToast(`Already applied to ${job.title}`);
      return;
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

    if (currentUser?.id || currentUser?.user_id) {
      try {
        await fetch(`${API_BASE_URL}/api/applications`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({
            job_id: jobId,
            applicant_id: currentUser.id || currentUser.user_id,
            resume_url: '',
          }),
        });
      } catch {
        // Keep optimistic UI state
      }
    }
  };

  const handleSendMessage = (e) => {
    e.preventDefault();
    const text = chatInput.trim();
    if (!text) return;
    setMessages((prev) => [...prev, { sender: 'You', text, time: 'Just now' }]);
    setChatInput('');
  };

  const completedTasks = checklist.filter((c) => c.done).length;
  const jobProgressPercent = Math.round((completedTasks / checklist.length) * 100);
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
    ringCircumference - (jobProgressPercent / 100) * ringCircumference;

  const navItems = [
    { id: 'home', label: 'Home', Icon: Home },
    { id: 'applications', label: 'My Applications', Icon: FileText },
    { id: 'saved', label: 'Saved Jobs', Icon: Bookmark },
    { id: 'messages', label: 'Messages', Icon: MessageSquare, badge: messages.length },
    { id: 'notifications', label: 'Notifications', Icon: Bell, badge: activities.length },
    { id: 'profile', label: 'Profile', Icon: User },
    { id: 'settings', label: 'Settings', Icon: Settings },
  ];

  const bottomNavItems = [
    { id: 'home', label: 'Home', Icon: Home },
    { id: 'applications', label: 'Jobs', Icon: Briefcase },
    { id: 'saved', label: 'Saved', Icon: Bookmark, badge: savedJobIds.length },
    { id: 'notifications', label: 'Alerts', Icon: Bell, badge: activities.length },
    { id: 'profile', label: 'Profile', Icon: User },
  ];

  const renderActivityIcon = (type) => {
    if (type === 'apply') return <Briefcase size={14} strokeWidth={2} />;
    if (type === 'view') return <Eye size={14} strokeWidth={2} />;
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

      {/* Left Forest Green Sidebar */}
      <aside className="jl-sidebar">
        <div
          className="jl-brand-block"
          onClick={() => setActiveNav('home')}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => e.key === 'Enter' && setActiveNav('home')}
        >
          <div className="jl-brand-row">
            <span className="jl-brand-box">
              <Briefcase size={16} strokeWidth={2.2} />
            </span>
            <span className="jl-brand-title">HeyJob</span>
          </div>
          <span className="jl-brand-tagline">Find. Apply. Grow.</span>
        </div>

        <nav className="jl-side-nav">
          {navItems.map(({ id, label, Icon, badge }) => (
            <button
              key={id}
              type="button"
              className={`jl-side-link ${activeNav === id ? 'active' : ''}`}
              onClick={() => setActiveNav(id)}
            >
              <span className="jl-side-link-left">
                <Icon size={16} strokeWidth={2} className="jl-side-icon" />
                <span>{label}</span>
              </span>
              {badge > 0 && <span className="jl-side-pill">{badge}</span>}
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
          <span className="jl-mini-progress-label">{jobProgressPercent}%</span>
        </div>
      </aside>

      {/* Right Main Area (Topbar + Workspace) */}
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
            <Search size={15} strokeWidth={2} className="jl-search-glyph" />
            <input
              type="text"
              placeholder="Search for jobs, companies, or skills..."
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
                <span className="jl-mobile-msg-badge">{messages.length}</span>
              )}
            </button>

            <button
              type="button"
              className="jl-icon-notif"
              onClick={() => setActiveNav('notifications')}
              title="Notifications"
            >
              <Bell size={16} strokeWidth={2} />
              {activities.length > 0 && <span className="jl-notif-dot" />}
            </button>

            <div className="jl-user-menu-wrap">
              <button
                type="button"
                className="jl-user-chip"
                onClick={() => setProfileMenuOpen((o) => !o)}
              >
                <span className="jl-user-chip-avatar">{initial}</span>
                <span>{firstName}</span>
                <ChevronDown size={14} strokeWidth={2} className="jl-caret" />
              </button>

              {profileMenuOpen && (
                <div className="jl-user-dropdown">
                  <div className="jl-dropdown-meta">
                    <strong>{fullName}</strong>
                    <span>{currentUser?.email || 'No email on file'}</span>
                  </div>
                  <button type="button" onClick={openEditProfile}>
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
          {/* Left Profile Card */}
          <section className="jl-profile-column">
            <div className="jl-card jl-profile-card">
              <div className="jl-big-avatar">{initial}</div>
              <h2 className="jl-member-name">{fullName}</h2>

              <p className="jl-member-role">
                <GraduationCap size={14} strokeWidth={2} />
                <span>{profileData.headline || 'Headline not set yet'}</span>
              </p>

              <p className="jl-member-loc">
                <MapPin size={14} strokeWidth={2} />
                <span>{profileData.location || 'Location not set yet'}</span>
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
                    style={{ width: `${profileStrengthPercent}%` }}
                  />
                </div>
              </div>
            </div>
          </section>

          {/* Center Feed / Tab Content */}
          <section className="jl-center-column">
            {activeNav === 'home' && (
              <>
                <div className="jl-welcome-banner">
                  <div className="jl-welcome-copy">
                    <h1>Welcome, {firstName}!</h1>
                    <p>
                      {profileData.targetRole
                        ? `Target role: ${profileData.targetRole}${
                            profileData.workSetup ? ` • ${profileData.workSetup}` : ''
                          }`
                        : 'Fill out your profile questions to personalize your dashboard.'}
                    </p>
                  </div>
                  <div className="jl-banner-graphic" aria-hidden="true">
                    <Briefcase size={24} strokeWidth={2} />
                  </div>
                </div>

                <div className="jl-stats-strip">
                  <button
                    type="button"
                    className="jl-stat-card"
                    onClick={() => setActiveNav('applications')}
                  >
                    <span className="jl-stat-icon green">
                      <Briefcase size={16} strokeWidth={2} />
                    </span>
                    <div className="jl-stat-text">
                      <strong>{appliedJobIds.length}</strong>
                      <span>Applications</span>
                    </div>
                    <ArrowRight size={15} strokeWidth={2} className="jl-stat-arrow" />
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
                    <ArrowRight size={15} strokeWidth={2} className="jl-stat-arrow" />
                  </button>

                  <button
                    type="button"
                    className="jl-stat-card"
                    onClick={() => setActiveNav('applications')}
                  >
                    <span className="jl-stat-icon mint">
                      <CheckCircle2 size={16} strokeWidth={2} />
                    </span>
                    <div className="jl-stat-text">
                      <strong>{interviewsCount}</strong>
                      <span>Interviews</span>
                    </div>
                    <ArrowRight size={15} strokeWidth={2} className="jl-stat-arrow" />
                  </button>
                </div>

                <div className="jl-card jl-jobs-card">
                  <div className="jl-card-head">
                    <div className="jl-card-head-title">
                      <Briefcase size={16} strokeWidth={2} className="jl-head-icon" />
                      <h2>Recommended Jobs</h2>
                    </div>
                    <button
                      type="button"
                      className="jl-see-all-btn"
                      onClick={() => setActiveNav('applications')}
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
                      <p className="jl-empty-title">Loading job listings...</p>
                      <p className="jl-empty-desc">
                        Fetching open positions from your backend.
                      </p>
                    </div>
                  ) : filteredJobs.length === 0 ? (
                    <div className="jl-empty-state">
                      <span className="jl-empty-icon">
                        <Briefcase size={18} strokeWidth={2} />
                      </span>
                      <p className="jl-empty-title">No job listings available yet</p>
                      <p className="jl-empty-desc">
                        Listings from your database will appear here as soon as they are posted.
                      </p>
                    </div>
                  ) : (
                    <div className="jl-jobs-stack">
                      {filteredJobs.map((job, idx) => {
                        const jobId = job.job_id || job.id || idx;
                        const isApplied = appliedJobIds.includes(jobId);
                        const isSaved = savedJobIds.includes(jobId);

                        return (
                          <div key={jobId} className="jl-job-item">
                            <div className="jl-job-left">
                              <div className={`jl-company-mark tone-${idx % 3}`}>
                                {(job.company_name || 'J').charAt(0).toUpperCase()}
                              </div>
                              <div className="jl-job-details">
                                <h3>{job.title}</h3>
                                <div className="jl-company-name">{job.company_name}</div>
                                <div className="jl-job-tags">
                                  {job.location && (
                                    <span className="jl-tag-pair">
                                      <MapPin size={12} strokeWidth={2} />
                                      <span>{job.location}</span>
                                    </span>
                                  )}
                                  {job.location && job.job_type && <span>•</span>}
                                  {job.job_type && (
                                    <span className="jl-tag-pair">
                                      <Clock size={12} strokeWidth={2} />
                                      <span>{job.job_type}</span>
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>

                            <div className="jl-job-right">
                              {job.salary_range && (
                                <span className="jl-pay-pill">{job.salary_range}</span>
                              )}
                              <button
                                type="button"
                                className={`jl-save-btn ${isSaved ? 'saved' : ''}`}
                                onClick={() => handleToggleSaveJob(jobId, job.title)}
                                title={isSaved ? 'Saved' : 'Save job'}
                              >
                                <Star
                                  size={14}
                                  strokeWidth={2}
                                  fill={isSaved ? 'currentColor' : 'none'}
                                />
                              </button>
                              <button
                                type="button"
                                className={`jl-apply-cta ${isApplied ? 'applied' : ''}`}
                                onClick={() => handleApplyJob(job)}
                              >
                                {isApplied ? (
                                  <span className="jl-btn-inline">
                                    <span>Applied</span>
                                    <Check size={13} strokeWidth={2.5} />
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
                      {profileData.completedSetup ? 'Explore Jobs' : 'Answer Questions'}
                    </span>
                    <ArrowRight size={14} strokeWidth={2.2} />
                  </button>
                </div>
              </>
            )}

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
                    <p className="jl-empty-title">No job listings available yet</p>
                    <p className="jl-empty-desc">
                      Once jobs are added to your system, you can apply and track them here.
                    </p>
                  </div>
                ) : (
                  <div className="jl-jobs-stack">
                    {filteredJobs.map((job, idx) => {
                      const jobId = job.job_id || job.id || idx;
                      const isApplied = appliedJobIds.includes(jobId);
                      return (
                        <div key={jobId} className="jl-job-item">
                          <div className="jl-job-left">
                            <div className={`jl-company-mark tone-${idx % 3}`}>
                              {(job.company_name || 'J').charAt(0).toUpperCase()}
                            </div>
                            <div className="jl-job-details">
                              <h3>{job.title}</h3>
                              <div className="jl-company-name">{job.company_name}</div>
                              <div className="jl-job-tags">
                                {job.location && (
                                  <span className="jl-tag-pair">
                                    <MapPin size={12} strokeWidth={2} />
                                    <span>{job.location}</span>
                                  </span>
                                )}
                                {job.location && job.job_type && <span>•</span>}
                                {job.job_type && (
                                  <span className="jl-tag-pair">
                                    <Clock size={12} strokeWidth={2} />
                                    <span>{job.job_type}</span>
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                          <div className="jl-job-right">
                            {job.salary_range && (
                              <span className="jl-pay-pill">{job.salary_range}</span>
                            )}
                            <button
                              type="button"
                              className={`jl-apply-cta ${isApplied ? 'applied' : ''}`}
                              onClick={() => handleApplyJob(job)}
                            >
                              {isApplied ? (
                                <span className="jl-btn-inline">
                                  <span>Applied</span>
                                  <Check size={13} strokeWidth={2.5} />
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
            )}

            {activeNav === 'saved' && (
              <div className="jl-card jl-panel-card">
                <div className="jl-card-head">
                  <h2>Saved Jobs ({savedJobIds.length})</h2>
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
                    <span className="jl-empty-icon">
                      <Bookmark size={18} strokeWidth={2} />
                    </span>
                    <p className="jl-empty-title">No saved jobs yet</p>
                    <p className="jl-empty-desc">
                      Click the star icon on any job listing to bookmark it for later.
                    </p>
                  </div>
                ) : (
                  <div className="jl-jobs-stack">
                    {jobs
                      .filter((j, idx) => savedJobIds.includes(j.job_id || j.id || idx))
                      .map((job, idx) => {
                        const jobId = job.job_id || job.id || idx;
                        const isApplied = appliedJobIds.includes(jobId);
                        return (
                          <div key={jobId} className="jl-job-item">
                            <div className="jl-job-details">
                              <h3>{job.title}</h3>
                              <div className="jl-company-name">
                                {job.company_name}
                                {job.location ? ` • ${job.location}` : ''}
                              </div>
                            </div>
                            <div className="jl-job-right">
                              <button
                                type="button"
                                className={`jl-apply-cta ${isApplied ? 'applied' : ''}`}
                                onClick={() => handleApplyJob(job)}
                              >
                                {isApplied ? (
                                  <span className="jl-btn-inline">
                                    <span>Applied</span>
                                    <Check size={13} strokeWidth={2.5} />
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
            )}

            {activeNav === 'messages' && (
              <div className="jl-card jl-panel-card">
                <div className="jl-card-head">
                  <h2>Messages</h2>
                  <button
                    type="button"
                    className="jl-see-all-btn"
                    onClick={() => setActiveNav('home')}
                  >
                    <ArrowLeft size={13} strokeWidth={2} />
                    <span>Back to Home</span>
                  </button>
                </div>
                <div className="jl-msg-thread">
                  {messages.map((m, i) => (
                    <div
                      key={i}
                      className={`jl-msg-row ${m.sender === 'You' ? 'outgoing' : 'incoming'}`}
                    >
                      <div className="jl-msg-meta">
                        <strong>{m.sender}</strong>
                        <span>{m.time}</span>
                      </div>
                      <p>{m.text}</p>
                    </div>
                  ))}
                </div>
                <form className="jl-msg-composer" onSubmit={handleSendMessage}>
                  <input
                    type="text"
                    placeholder="Write a message..."
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                  />
                  <button type="submit" className="jl-apply-cta">
                    <span className="jl-btn-inline">
                      <span>Send</span>
                      <Send size={13} strokeWidth={2} />
                    </span>
                  </button>
                </form>
              </div>
            )}

            {activeNav === 'profile' && (
              <div className="jl-card jl-panel-card">
                <div className="jl-card-head">
                  <h2>Candidate Profile</h2>
                  <div className="jl-head-actions">
                    <button
                      type="button"
                      className="jl-apply-cta"
                      onClick={openEditProfile}
                    >
                      {profileData.completedSetup
                        ? 'Edit Profile'
                        : 'Answer Questions'}
                    </button>
                    <button
                      type="button"
                      className="jl-see-all-btn"
                      onClick={() => setActiveNav('home')}
                    >
                      <ArrowLeft size={13} strokeWidth={2} />
                      <span>Back to Home</span>
                    </button>
                  </div>
                </div>

                <div className="jl-profile-detail-block">
                  <div className="jl-profile-hero-row">
                    <div className="jl-big-avatar">{initial}</div>
                    <div>
                      <h3>{fullName}</h3>
                      <p className="jl-company-name">
                        {[
                          profileData.headline,
                          profileData.location,
                          profileData.targetRole
                            ? `Target: ${profileData.targetRole}`
                            : '',
                          profileData.workSetup,
                        ]
                          .filter(Boolean)
                          .join(' • ') || 'No profile details filled out yet.'}
                      </p>
                    </div>
                  </div>

                  <div className="jl-detail-section">
                    <h4>About / Bio</h4>
                    <p className="jl-detail-bio">
                      {profileData.bio ||
                        'No bio provided yet. Click Edit Profile to add a summary.'}
                    </p>
                  </div>

                  <div className="jl-detail-section">
                    <h4>Skills</h4>
                    {skillList.length > 0 ? (
                      <div className="jl-skills-row">
                        {skillList.map((skill) => (
                          <span key={skill} className="jl-pay-pill">
                            {skill}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <p className="jl-detail-bio">No skills added yet.</p>
                    )}
                  </div>
                </div>
              </div>
            )}

            {(activeNav === 'notifications' || activeNav === 'settings') && (
              <div className="jl-card jl-panel-card">
                <div className="jl-card-head">
                  <h2>
                    {activeNav === 'notifications'
                      ? 'Notifications'
                      : 'Account Settings'}
                  </h2>
                  <button
                    type="button"
                    className="jl-see-all-btn"
                    onClick={() => setActiveNav('home')}
                  >
                    <ArrowLeft size={13} strokeWidth={2} />
                    <span>Back to Home</span>
                  </button>
                </div>
                <div className="jl-detail-section">
                  <h4>Account Session</h4>
                  <p className="jl-detail-bio">
                    Signed in as <strong>{fullName}</strong> (
                    {currentUser?.email || 'No email on file'}).
                  </p>
                </div>
                {activeNav === 'settings' && (
                  <div className="jl-settings-footer">
                    <button
                      type="button"
                      className="jl-apply-cta"
                      onClick={onLogout}
                    >
                      Log Out of Session
                    </button>
                  </div>
                )}
              </div>
            )}
          </section>

          {/* Right Insights Column */}
          <aside className="jl-right-column">
            <div className="jl-card jl-progress-card">
              <div className="jl-card-head">
                <div className="jl-card-head-title">
                  <TrendingUp size={16} strokeWidth={2} className="jl-head-icon" />
                  <h2>Your Job Progress</h2>
                </div>
                <button
                  type="button"
                  className="jl-see-all-btn"
                  onClick={() => setActiveNav('profile')}
                >
                  <span>View Details</span>
                  <ArrowRight size={13} strokeWidth={2} />
                </button>
              </div>

              <div className="jl-progress-body">
                <div className="jl-donut-wrap">
                  <svg className="jl-donut-svg" viewBox="0 0 84 84">
                    <circle
                      className="jl-donut-bg"
                      cx="42"
                      cy="42"
                      r="34"
                      strokeWidth="8"
                    />
                    <circle
                      className="jl-donut-fg"
                      cx="42"
                      cy="42"
                      r="34"
                      strokeWidth="8"
                      strokeDasharray={ringCircumference}
                      strokeDashoffset={ringOffset}
                    />
                  </svg>
                  <span className="jl-donut-label">{jobProgressPercent}%</span>
                </div>

                <ul className="jl-checklist">
                  {checklist.map((item) => (
                    <li key={item.id}>
                      <button
                        type="button"
                        className={`jl-check-row ${item.done ? 'done' : ''}`}
                        onClick={() => handleToggleChecklist(item.id)}
                      >
                        <span className="jl-check-circle">
                          {item.done && <Check size={10} strokeWidth={3} />}
                        </span>
                        <span>{item.label}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="jl-card jl-quick-card">
              <div className="jl-card-head-title">
                <Zap size={16} strokeWidth={2} className="jl-head-icon" />
                <h2>Quick Actions</h2>
              </div>
              <div className="jl-quick-grid">
                <button
                  type="button"
                  className="jl-quick-tile"
                  onClick={() => {
                    handleToggleChecklist('resume');
                    showToast('Resume checklist toggled');
                  }}
                >
                  <Upload size={15} strokeWidth={2} />
                  <small>Upload Resume</small>
                </button>
                <button
                  type="button"
                  className="jl-quick-tile"
                  onClick={() => setActiveNav('applications')}
                >
                  <Search size={15} strokeWidth={2} />
                  <small>Browse Jobs</small>
                </button>
                <button
                  type="button"
                  className="jl-quick-tile"
                  onClick={() => setActiveNav('applications')}
                >
                  <ClipboardList size={15} strokeWidth={2} />
                  <small>Track Applications</small>
                </button>
                <button
                  type="button"
                  className="jl-quick-tile"
                  onClick={openEditProfile}
                >
                  <Star size={15} strokeWidth={2} />
                  <small>Update Skills</small>
                </button>
              </div>
            </div>

            <div className="jl-card jl-activity-card">
              <div className="jl-card-head">
                <div className="jl-card-head-title">
                  <Clock size={16} strokeWidth={2} className="jl-head-icon" />
                  <h2>Recent Activity</h2>
                </div>
                <button
                  type="button"
                  className="jl-see-all-btn"
                  onClick={() => setActiveNav('notifications')}
                >
                  <span>See all</span>
                  <ArrowRight size={13} strokeWidth={2} />
                </button>
              </div>

              {activities.length === 0 ? (
                <div className="jl-empty-state jl-empty-state--compact">
                  <span className="jl-empty-icon">
                    <Clock size={16} strokeWidth={2} />
                  </span>
                  <p className="jl-empty-title">No activity yet</p>
                  <p className="jl-empty-desc">
                    Updates appear when you save your profile or apply to roles.
                  </p>
                </div>
              ) : (
                <div className="jl-activity-list">
                  {activities.slice(0, 3).map((act) => (
                    <div key={act.id} className="jl-activity-row">
                      <span className="jl-activity-dot" />
                      <span className="jl-activity-icon">
                        {renderActivityIcon(act.type)}
                      </span>
                      <div className="jl-activity-copy">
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
      </div>

      {/* Mobile Fixed Bottom Navigation (LinkedIn-style) */}
      <nav className="jl-bottom-nav" aria-label="Mobile navigation">
        {bottomNavItems.map(({ id, label, Icon, badge }) => (
          <button
            key={id}
            type="button"
            className={`jl-bottom-nav-item ${activeNav === id ? 'active' : ''}`}
            onClick={() => {
              setProfileMenuOpen(false);
              setActiveNav(id);
            }}
          >
            <span className="jl-bottom-nav-icon">
              <Icon size={20} strokeWidth={2} />
              {badge > 0 && <span className="jl-bottom-nav-badge">{badge}</span>}
            </span>
            <span className="jl-bottom-nav-label">{label}</span>
          </button>
        ))}
      </nav>

      {/* Profile Questionnaire Modal */}
      {isEditProfileOpen && (
        <div
          className="jl-modal-backdrop"
          onClick={() => setIsEditProfileOpen(false)}
        >
          <div
            className="jl-modal-box jl-questionnaire-box"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="jl-modal-header">
              <div className="jl-modal-title-group">
                <span className="jl-modal-eyebrow">Profile Setup</span>
                <h3>Profile Information Questionnaire</h3>
              </div>
              <button
                type="button"
                className="jl-modal-close"
                onClick={() => setIsEditProfileOpen(false)}
                aria-label="Close modal"
              >
                ×
              </button>
            </div>

            <div className="jl-questionnaire-progress">
              <div className="jl-questionnaire-progress-meta">
                <span>Required fields completion</span>
                <strong>{requiredFilledCount} / 4</strong>
              </div>
              <div className="jl-questionnaire-track">
                <div
                  className="jl-questionnaire-fill"
                  style={{ width: `${(requiredFilledCount / 4) * 100}%` }}
                />
              </div>
            </div>

            <form onSubmit={handleSaveProfile} className="jl-modal-form">
              <div className="jl-question-group">
                <div className="jl-question-group-label">Basic Details</div>

                <label className="jl-field">
                  <span className="jl-question-title">
                    <span className="jl-q-num">1</span>
                    <span>What is your full name? *</span>
                  </span>
                  <input
                    type="text"
                    value={draftProfile.fullName}
                    onChange={(e) =>
                      setDraftProfile((p) => ({ ...p, fullName: e.target.value }))
                    }
                    placeholder="Enter your full name"
                    required
                  />
                </label>

                <div className="jl-field">
                  <label htmlFor="q-headline" className="jl-question-title">
                    <span className="jl-q-num">2</span>
                    <span>What is your degree, attainment, or headline? *</span>
                  </label>
                  <select
                    id="q-headline"
                    value={customFields.headline ? '__other__' : draftProfile.headline}
                    onChange={(e) => handleDropdownChange('headline', e.target.value)}
                    disabled={isLoadingOptions}
                    required
                  >
                    <option value="">
                      {isLoadingOptions
                        ? 'Loading degrees...'
                        : 'Select degree or headline'}
                    </option>
                    {profileOptions.degrees.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                    <option value="__other__">Other (Specify)</option>
                  </select>
                  {customFields.headline && (
                    <input
                      type="text"
                      style={{ marginTop: '0.5rem' }}
                      value={draftProfile.headline}
                      onChange={(e) =>
                        setDraftProfile((p) => ({ ...p, headline: e.target.value }))
                      }
                      placeholder="Enter your school, degree, or headline"
                      required
                    />
                  )}
                </div>

                <div className="jl-field">
                  <label htmlFor="q-location" className="jl-question-title">
                    <span className="jl-q-num">3</span>
                    <span>Where are you located? *</span>
                  </label>
                  <select
                    id="q-location"
                    value={customFields.location ? '__other__' : draftProfile.location}
                    onChange={(e) => handleDropdownChange('location', e.target.value)}
                    disabled={isLoadingOptions}
                    required
                  >
                    <option value="">
                      {isLoadingOptions ? 'Loading locations...' : 'Select location'}
                    </option>
                    {profileOptions.locations.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                    <option value="__other__">Other (Specify)</option>
                  </select>
                  {customFields.location && (
                    <input
                      type="text"
                      style={{ marginTop: '0.5rem' }}
                      value={draftProfile.location}
                      onChange={(e) =>
                        setDraftProfile((p) => ({ ...p, location: e.target.value }))
                      }
                      placeholder="Enter your city / province, country"
                      required
                    />
                  )}
                </div>
              </div>

              <div className="jl-question-group">
                <div className="jl-question-group-label">Role &amp; Work Preferences</div>

                <div className="jl-field">
                  <label htmlFor="q-role" className="jl-question-title">
                    <span className="jl-q-num">4</span>
                    <span>What role or position are you looking for?</span>
                  </label>
                  <select
                    id="q-role"
                    value={customFields.targetRole ? '__other__' : draftProfile.targetRole}
                    onChange={(e) => handleDropdownChange('targetRole', e.target.value)}
                    disabled={isLoadingOptions}
                  >
                    <option value="">
                      {isLoadingOptions ? 'Loading roles...' : 'Select target role'}
                    </option>
                    {profileOptions.roleGroups.map((group) => (
                      <optgroup key={group.label} label={group.label}>
                        {group.options.map((role) => (
                          <option key={role} value={role}>
                            {role}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                    <option value="__other__">Other (Specify)</option>
                  </select>
                  {customFields.targetRole && (
                    <input
                      type="text"
                      style={{ marginTop: '0.5rem' }}
                      value={draftProfile.targetRole}
                      onChange={(e) =>
                        setDraftProfile((p) => ({ ...p, targetRole: e.target.value }))
                      }
                      placeholder="Enter the role you are looking for"
                    />
                  )}
                </div>

                <div className="jl-field">
                  <label htmlFor="q-worksetup" className="jl-question-title">
                    <span className="jl-q-num">5</span>
                    <span>What is your preferred work setup?</span>
                  </label>
                  <select
                    id="q-worksetup"
                    value={customFields.workSetup ? '__other__' : draftProfile.workSetup}
                    onChange={(e) => handleDropdownChange('workSetup', e.target.value)}
                    disabled={isLoadingOptions}
                  >
                    <option value="">
                      {isLoadingOptions ? 'Loading options...' : 'Select preference'}
                    </option>
                    {profileOptions.workSetups.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                    <option value="__other__">Other (Specify)</option>
                  </select>
                  {customFields.workSetup && (
                    <input
                      type="text"
                      style={{ marginTop: '0.5rem' }}
                      value={draftProfile.workSetup}
                      onChange={(e) =>
                        setDraftProfile((p) => ({ ...p, workSetup: e.target.value }))
                      }
                      placeholder="Enter your preferred work setup"
                    />
                  )}
                </div>
              </div>

              <div className="jl-question-group">
                <div className="jl-question-group-label">Skills &amp; Summary</div>

                <label className="jl-field">
                  <span className="jl-question-title">
                    <span className="jl-q-num">6</span>
                    <span>What are your key skills? *</span>
                  </span>
                  <small className="jl-field-hint">
                    Separate each skill with a comma so they display as badges on your profile.
                  </small>
                  <input
                    type="text"
                    value={draftProfile.skills}
                    onChange={(e) =>
                      setDraftProfile((p) => ({ ...p, skills: e.target.value }))
                    }
                    placeholder="List your skills separated by commas"
                    required
                  />
                </label>

                <label className="jl-field">
                  <span className="jl-question-title">
                    <span className="jl-q-num">7</span>
                    <span>Tell us briefly about yourself or your goals</span>
                  </span>
                  <textarea
                    rows={3}
                    value={draftProfile.bio}
                    onChange={(e) =>
                      setDraftProfile((p) => ({ ...p, bio: e.target.value }))
                    }
                    placeholder="Write a short summary..."
                  />
                </label>
              </div>

              <div className="jl-modal-actions">
                <button
                  type="button"
                  className="jl-cancel-btn"
                  onClick={() => setIsEditProfileOpen(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="jl-apply-cta"
                  disabled={isSavingProfile}
                >
                  {isSavingProfile ? 'Saving...' : 'Save Profile'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}