import { useMemo, useState, useEffect } from 'react';
import { AlertCircle, Plus } from 'lucide-react';
import AIStudyAssistant from './components/ai/AIStudyAssistant';
import BottomNavigation from './components/BottomNavigation';
import Header from './components/Header';
import FilterBar from './components/FilterBar';
import ResourceCard from './components/ResourceCard';
import ResourceFormModal from './components/ResourceFormModal';
import OnboardingModal from './components/OnboardingModal';
import PDFNotesViewerModal from './components/PDFNotesViewerModal';
import CollectionsView from './components/CollectionsView';
import ProfileView from './components/ProfileView';
import SavedResourcesView from './components/SavedResourcesView';
import EmptyState from './components/EmptyState';
import LoadingState from './components/LoadingState';
import StatsPanel from './components/StatsPanel';
import PlatformIcon from './components/PlatformIcon';
import { useResources } from './hooks/useResources';
import AuthScreen from './components/AuthScreen';
import { aiApi, profileApi, authApi, authToken, clearLocalUserData, onUnauthorized } from './lib/api';
import { CATEGORIES } from './lib/constants';

/** Auth gate: nothing in the app mounts (or fetches) until there is a valid session. */
export default function App() {
  const [session, setSession] = useState(authToken.get() ? 'checking' : 'out');
  const [user, setUser] = useState(null);

  useEffect(() => {
    if (session !== 'checking') return;
    authApi.me().then((r) => { setUser(r.data); setSession('in'); }).catch(() => { clearLocalUserData(); setSession('out'); });
  }, [session]);

  useEffect(() => onUnauthorized(() => { clearLocalUserData(); setUser(null); setSession('out'); }), []);

  const signOut = () => { clearLocalUserData(); setUser(null); setSession('out'); };

  if (session === 'checking') return <div className="flex min-h-screen items-center justify-center text-sm text-slate-500">Loading…</div>;
  if (session === 'out') return <AuthScreen onAuthenticated={(u) => { setUser(u); setSession('in'); }} />;
  return <AuthedApp key={user?._id} user={user} onSignOut={signOut} />;
}

function AuthedApp({ user, onSignOut }) {
  const { resources, loading, saving, error, createResource, updateResource, deleteResource, updateStatus, analyzeResource } = useResources();
  const [searchValue, setSearchValue] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [tagValue, setTagValue] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [activeResource, setActiveResource] = useState(null);
  const [activeTab, setActiveTab] = useState('library');

  // Document Viewer State
  const [docModalResource, setDocModalResource] = useState(null);
  const [docModalOpen, setDocModalOpen] = useState(false);

  // Onboarding Profile State
  const [profile, setProfile] = useState(null);
  const [showOnboarding, setShowOnboarding] = useState(false);

  useEffect(() => {
    const fetchProfile = async () => {
      try {
        const response = await profileApi.get();
        if (response?.success && response?.data?.isProfileComplete) {
          setProfile({ ...response.data, name: response.data.fullName, year: response.data.academicYear });
        } else {
          setShowOnboarding(true);
        }
      } catch (err) {
        console.error('Failed to load profile from backend:', err);
        setShowOnboarding(true);
      }
    };
    fetchProfile();
  }, []);

  const handleOnboardingComplete = async (data) => {
    try {
      const response = await profileApi.update({ ...data, fullName: data.name || user?.fullName, academicYear: data.year });
      if (response?.success) {
        setProfile({ ...response.data, name: response.data.fullName, year: response.data.academicYear });
        setShowOnboarding(false);
      }
    } catch (err) {
      window.alert(`Could not save your profile: ${err.message}`);
    }
  };

  const handleLogout = onSignOut;

  const handleViewDoc = (resource) => {
    setDocModalResource(resource);
    setDocModalOpen(true);
  };

  const filteredResources = useMemo(() => {
    return resources.filter((resource) => {
      const displayCategory = resource.uiCategory || resource.category;

      const matchesSearch = [
        resource.title,
        resource.description,
        displayCategory,
        resource.notesContent || '',
        ...(resource.tags || []),
      ]
        .join(' ')
        .toLowerCase()
        .includes(searchValue.trim().toLowerCase());

      const matchesCategory = selectedCategory === 'All' || displayCategory === selectedCategory;
      const matchesTag =
        !tagValue.trim() || (resource.tags || []).some((tag) => tag.toLowerCase().includes(tagValue.trim().toLowerCase()));

      return matchesSearch && matchesCategory && matchesTag;
    });
  }, [resources, searchValue, selectedCategory, tagValue]);

  const openCreateModal = () => {
    setActiveResource(null);
    setModalOpen(true);
  };

  const openEditModal = (resource) => {
    setActiveResource(resource);
    setModalOpen(true);
  };

  const closeModal = () => {
    setActiveResource(null);
    setModalOpen(false);
  };

  const handleSubmit = async (payload) => {
    try {
      if (activeResource?.id) {
        await updateResource(activeResource.id, payload);
      } else {
        await createResource(payload);
      }
      closeModal();
    } catch {
      // Error is surfaced via useResources hook error state
    }
  };

  const handleDelete = async (id) => {
    const confirmed = window.confirm('Delete this resource from your hub?');
    if (!confirmed) return;
    await deleteResource(id);
  };

  const clearFilters = () => {
    setSearchValue('');
    setSelectedCategory('All');
    setTagValue('');
  };

  return (
    <div className="min-h-screen bg-slate-100 text-slate-800 antialiased">
      {/* 
        App container simulating a native device container. 
        It centers on desktop/tablet viewports, and fits full screen on mobile.
      */}
      <div className="relative mx-auto flex min-h-screen max-w-md flex-col bg-slate-50 pb-28 shadow-2xl md:max-w-lg lg:max-w-xl">
        {/* Top Native Header Bar */}
        <Header totalResources={resources.length} profile={profile} />

        {/* Global Error Banner */}
        {error && (
          <div className="mx-4 mt-4 flex items-start gap-2.5 rounded-2xl border border-rose-100 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700 shadow-sm">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-500" />
            <p>{error}</p>
          </div>
        )}

        {/* Dynamic Tab Switcher */}
        <main className="flex-1 py-4 space-y-4">
          {/* TAB 1: LIBRARY (HOME SCREEN) */}
          {activeTab === 'library' && (
            <div className="space-y-4">
              {/* Stats pill row */}
              <StatsPanel resources={resources} />

              {/* Search Bar & Filter Chips */}
              <FilterBar
                searchValue={searchValue}
                selectedCategory={selectedCategory}
                tagValue={tagValue}
                onSearchChange={setSearchValue}
                onCategoryChange={setSelectedCategory}
                onTagChange={setTagValue}
                onClear={clearFilters}
              />

              {/* Resource Feed */}
              <section className="space-y-3.5">
                <div className="px-5 flex items-center justify-between">
                  <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                    Saved Items ({filteredResources.length})
                  </h2>
                </div>

                {loading ? (
                  <LoadingState />
                ) : filteredResources.length === 0 ? (
                  <div className="px-4">
                    <EmptyState hasResources={resources.length > 0} onCreate={openCreateModal} />
                  </div>
                ) : (
                  <div className="space-y-4 px-4">
                    {filteredResources.map((resource) => (
                      <ResourceCard
                        key={resource.id}
                        resource={resource}
                        onEdit={openEditModal}
                        onDelete={handleDelete}
                        onViewDoc={handleViewDoc}
                      />
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}

          {/* TAB 2: COLLECTIONS */}
          {activeTab === 'collections' && (
            <CollectionsView
              resources={resources}
              onEdit={openEditModal}
              onDelete={handleDelete}
              onViewDoc={handleViewDoc}
            />
          )}


          {/* TAB 3: ASK AI — uses existing RAG + Gemini fallback */}
          {activeTab === 'ai' && (
            <div className="space-y-4">
              <AIStudyAssistant resources={resources} />
            </div>
          )}

          {/* TAB 4: SAVED RESOURCES */}
          {activeTab === 'saved' && <SavedResourcesView />}

          {/* TAB 5: USER PROFILE */}
          {activeTab === 'profile' && (
            <ProfileView
              resources={resources}
              profile={profile}
              onEditProfile={() => setShowOnboarding(true)}
              onLogout={handleLogout}
            />
          )}
        </main>

        {/* Floating Action Button (FAB) */}
        <button
          type="button"
          onClick={openCreateModal}
          className="fixed bottom-20 right-5 z-40 flex h-14 w-14 items-center justify-center rounded-full bg-blue-600 text-white shadow-lg shadow-blue-600/30 hover:bg-blue-700 hover:scale-105 active:scale-95 transition-all duration-200"
          aria-label="Add resource"
        >
          <Plus className="h-6.5 w-6.5 stroke-[2.5px]" />
        </button>

        {/* Bottom Navigation Bar */}
        <BottomNavigation activeTab={activeTab} setActiveTab={setActiveTab} />

        {/* Capture Input Modal Sheet */}
        <ResourceFormModal
          isOpen={modalOpen}
          resource={activeResource}
          onClose={closeModal}
          onSubmit={handleSubmit}
          saving={saving}
        />

        {/* PDF & Notes Document Viewer Modal */}
        <PDFNotesViewerModal
          isOpen={docModalOpen}
          resource={docModalResource}
          onClose={() => {
            setDocModalOpen(false);
            setDocModalResource(null);
          }}
          updateStatus={updateStatus}
          analyzeResource={analyzeResource}
        />

        {/* User Onboarding Welcome Modal */}
        <OnboardingModal
          isOpen={showOnboarding}
          profile={profile}
          onComplete={handleOnboardingComplete}
        />
      </div>
    </div>
  );
}
