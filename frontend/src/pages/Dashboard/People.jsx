import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Users,
  User,
  Edit3,
  Check,
  X,
  Trash2,
  GitMerge,
  Scissors,
  ArrowLeft,
  ShieldCheck,
  ShieldOff,
  Loader2,
  CheckCircle2,
  UserPlus,
  RefreshCw,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { faceAPI, searchAPI } from '../../services/api';
import AuthImage from '../../components/ui/AuthImage';
import PhotoModal from '../../components/ui/PhotoModal';

export default function People() {
  const [people, setPeople] = useState([]);
  const [isLoading, setIsLoading] = useState(true);

  // Selected person gallery state
  const [activePerson, setActivePerson] = useState(null);
  const [personPhotos, setPersonPhotos] = useState([]);
  const [loadingPhotos, setLoadingPhotos] = useState(false);
  const [lightboxPhoto, setLightboxPhoto] = useState(null);

  // Rename state
  const [renamingId, setRenamingId] = useState(null);
  const [renameValue, setRenameValue] = useState('');

  // Merge mode state (in People Grid view)
  const [mergeMode, setMergeMode] = useState(false);
  const [mergeSelectedIds, setMergeSelectedIds] = useState([]);
  const [mergeTargetId, setMergeTargetId] = useState('');

  // Split / Reassign state (in Person Gallery view)
  const [selectedFaceIds, setSelectedFaceIds] = useState([]);
  const [reassignFaceItem, setReassignFaceItem] = useState(null);
  const [reassignTarget, setReassignTarget] = useState('NEW');
  const [reassignNewName, setReassignNewName] = useState('');

  // Biometric consent & controls
  const [consent, setConsent] = useState({ biometricConsent: true, totalFaces: 0 });
  const [busyAction, setBusyAction] = useState(false);

  const loadPeopleAndConsent = async () => {
    setIsLoading(true);
    try {
      const [peopleRes, consentRes] = await Promise.all([
        faceAPI.getPeople(),
        faceAPI.getConsent(),
      ]);
      if (peopleRes.data?.success) {
        setPeople(peopleRes.data.data || []);
      }
      if (consentRes.data?.success) {
        setConsent(consentRes.data.data || { biometricConsent: true, totalFaces: 0 });
      }
    } catch (error) {
      console.error('Failed to load people:', error);
      toast.error('Failed to load face groups');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadPeopleAndConsent();
  }, []);

  // Listen to deletions from PhotoModal
  useEffect(() => {
    const handlePhotoDeleted = (e) => {
      const deletedIds = e.detail || [];
      setPersonPhotos((prev) => prev.filter((p) => !deletedIds.includes(p._id)));
      loadPeopleAndConsent();
    };
    const handlePhotoVaulted = (e) => {
      const vaultedId = e.detail;
      setPersonPhotos((prev) => prev.filter((p) => p._id !== vaultedId));
      loadPeopleAndConsent();
    };
    window.addEventListener('photoDeleted', handlePhotoDeleted);
    window.addEventListener('photoVaulted', handlePhotoVaulted);
    return () => {
      window.removeEventListener('photoDeleted', handlePhotoDeleted);
      window.removeEventListener('photoVaulted', handlePhotoVaulted);
    };
  }, []);

  const openPersonGallery = async (person) => {
    setActivePerson(person);
    setSelectedFaceIds([]);
    setLoadingPhotos(true);
    try {
      const res = await faceAPI.getPersonPhotos(person._id);
      if (res.data?.success) {
        setPersonPhotos(res.data.data || []);
      }
    } catch {
      toast.error('Failed to load photos for this person');
    } finally {
      setLoadingPhotos(false);
    }
  };

  const handleRenameSubmit = async (personId) => {
    const trimmed = renameValue.trim();
    if (!trimmed) {
      toast.error('Name cannot be empty');
      return;
    }
    setBusyAction(true);
    try {
      const res = await faceAPI.renamePerson(personId, trimmed);
      if (res.data?.success) {
        toast.success(`Renamed to "${trimmed}"`);
        setPeople((prev) =>
          prev.map((p) => (p._id === personId ? { ...p, personName: trimmed, isLabeled: true } : p))
        );
        if (activePerson?._id === personId) {
          setActivePerson((prev) => ({ ...prev, personName: trimmed, isLabeled: true }));
        }
        setRenamingId(null);
      }
    } catch (error) {
      toast.error(error.response?.data?.message || 'Rename failed');
    } finally {
      setBusyAction(false);
    }
  };

  const toggleMergeSelection = (personId) => {
    setMergeSelectedIds((prev) => {
      const next = prev.includes(personId) ? prev.filter((id) => id !== personId) : [...prev, personId];
      if (!next.includes(mergeTargetId)) {
        setMergeTargetId(next[0] || '');
      }
      return next;
    });
  };

  const handleMergeSubmit = async () => {
    if (mergeSelectedIds.length < 2) {
      toast.error('Select at least 2 people to merge');
      return;
    }
    const targetId = mergeTargetId || mergeSelectedIds[0];
    const sourceIds = mergeSelectedIds.filter((id) => id !== targetId);

    setBusyAction(true);
    try {
      const res = await faceAPI.mergePeople({ targetPersonId: targetId, sourcePersonIds: sourceIds });
      if (res.data?.success) {
        toast.success(res.data.message);
        setMergeMode(false);
        setMergeSelectedIds([]);
        setMergeTargetId('');
        await loadPeopleAndConsent();
      }
    } catch (error) {
      toast.error(error.response?.data?.message || 'Failed to merge people');
    } finally {
      setBusyAction(false);
    }
  };

  const handleDeletePerson = async (person) => {
    const label = person.isLabeled ? person.personName : 'this unknown person group';
    if (
      !window.confirm(
        `Delete biometric face data for ${label}? Your photos will stay intact, only face grouping data will be removed.`
      )
    ) {
      return;
    }

    setBusyAction(true);
    try {
      const res = await faceAPI.deletePerson(person._id);
      if (res.data?.success) {
        toast.success('Person biometric profile deleted');
        if (activePerson?._id === person._id) {
          setActivePerson(null);
          setPersonPhotos([]);
        }
        await loadPeopleAndConsent();
      }
    } catch {
      toast.error('Failed to delete person profile');
    } finally {
      setBusyAction(false);
    }
  };

  const toggleFaceSelection = (e, faceId) => {
    e.stopPropagation();
    setSelectedFaceIds((prev) =>
      prev.includes(faceId) ? prev.filter((id) => id !== faceId) : [...prev, faceId]
    );
  };

  const handleSplitSelected = async () => {
    if (selectedFaceIds.length === 0) return;
    const newName = window.prompt('Optional name for the new person group (leave blank for Unknown):', '');
    if (newName === null) return; // User clicked Cancel

    setBusyAction(true);
    try {
      const res = await faceAPI.splitFaces({ faceIds: selectedFaceIds, newName });
      if (res.data?.success) {
        toast.success(res.data.message);
        setSelectedFaceIds([]);
        await loadPeopleAndConsent();
        if (activePerson) {
          const updated = await faceAPI.getPersonPhotos(activePerson._id);
          const remaining = updated.data?.data || [];
          if (remaining.length === 0) {
            setActivePerson(null);
          } else {
            setPersonPhotos(remaining);
          }
        }
      }
    } catch (error) {
      toast.error(error.response?.data?.message || 'Failed to split faces');
    } finally {
      setBusyAction(false);
    }
  };

  const handleReassignSubmit = async () => {
    if (!reassignFaceItem) return;
    setBusyAction(true);
    try {
      const payload =
        reassignTarget === 'NEW'
          ? { targetPersonId: 'NEW', newName: reassignNewName }
          : { targetPersonId: reassignTarget };
      const res = await faceAPI.reassignFace(reassignFaceItem.faceId, payload);
      if (res.data?.success) {
        toast.success(res.data.message);
        setReassignFaceItem(null);
        setReassignTarget('NEW');
        setReassignNewName('');
        await loadPeopleAndConsent();
        if (activePerson) {
          const updated = await faceAPI.getPersonPhotos(activePerson._id);
          const remaining = updated.data?.data || [];
          if (remaining.length === 0) {
            setActivePerson(null);
          } else {
            setPersonPhotos(remaining);
          }
        }
      }
    } catch (error) {
      toast.error(error.response?.data?.message || 'Failed to reassign face');
    } finally {
      setBusyAction(false);
    }
  };

  const handleToggleConsent = async () => {
    const nextVal = !consent.biometricConsent;
    let wipeExisting = false;
    if (!nextVal && consent.totalFaces > 0) {
      wipeExisting = window.confirm(
        `Disable automatic face recognition? Click OK to ALSO delete your ${consent.totalFaces} existing face record(s), or Cancel to keep existing groups and only stop scanning new uploads.`
      );
    }

    setBusyAction(true);
    try {
      const res = await faceAPI.updateConsent({ biometricConsent: nextVal, wipeExisting });
      if (res.data?.success) {
        toast.success(res.data.message);
        if (wipeExisting) {
          setActivePerson(null);
          setPersonPhotos([]);
        }
        await loadPeopleAndConsent();
      }
    } catch {
      toast.error('Failed to update biometric settings');
    } finally {
      setBusyAction(false);
    }
  };

  const handleDeleteAllFaces = async () => {
    if (
      !window.confirm(
        `Permanently delete ALL ${consent.totalFaces} stored face embeddings and face crops? Your uploaded photos will remain untouched.`
      )
    ) {
      return;
    }

    setBusyAction(true);
    try {
      const res = await faceAPI.deleteAll();
      if (res.data?.success) {
        toast.success(res.data.message);
        setActivePerson(null);
        setPersonPhotos([]);
        await loadPeopleAndConsent();
      }
    } catch {
      toast.error('Failed to delete biometric data');
    } finally {
      setBusyAction(false);
    }
  };

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="max-w-6xl mx-auto space-y-8 pb-20">
      {/* Top Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="flex items-start gap-3">
          {activePerson && (
            <button
              onClick={() => {
                setActivePerson(null);
                setSelectedFaceIds([]);
              }}
              className="mt-1 p-2 rounded-xl bg-white border border-gray-200 text-gray-600 hover:bg-gray-50 transition-colors"
              title="Back to All People"
            >
              <ArrowLeft size={20} />
            </button>
          )}
          <div>
            <h1 className="text-3xl font-extrabold tracking-tight flex items-center gap-3 text-gray-900">
              <span className="p-2 bg-indigo-100 text-[#6c5ce7] rounded-xl">
                <Users className="w-7 h-7" />
              </span>
              {activePerson ? (
                <span className="flex items-center gap-2">
                  {activePerson.personName}
                  {!activePerson.isLabeled && (
                    <span className="text-xs font-semibold bg-amber-100 text-amber-700 px-2.5 py-0.5 rounded-full">
                      Unnamed
                    </span>
                  )}
                </span>
              ) : (
                'People & Faces'
              )}
            </h1>
            <p className="text-gray-500 text-sm mt-1">
              {activePerson
                ? `${personPhotos.length} photo(s) matched with InsightFace embeddings. Click a photo to view or select faces to split/reassign wrong matches.`
                : 'Automatic user-isolated face recognition and grouping. Private vault and trashed photos stay hidden.'}
            </p>
          </div>
        </div>

        {/* Biometric Consent & Toolbar */}
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={handleToggleConsent}
            disabled={busyAction}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors ${
              consent.biometricConsent
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                : 'bg-gray-100 text-gray-600 border-gray-200 hover:bg-gray-200'
            }`}
          >
            {consent.biometricConsent ? <ShieldCheck size={15} /> : <ShieldOff size={15} />}
            Face Indexing: {consent.biometricConsent ? 'ON' : 'OFF'}
          </button>

          {!activePerson && people.length >= 2 && (
            <button
              onClick={() => {
                setMergeMode((m) => !m);
                setMergeSelectedIds([]);
                setMergeTargetId('');
              }}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors ${
                mergeMode
                  ? 'bg-[#6c5ce7] text-white border-[#6c5ce7]'
                  : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-50'
              }`}
            >
              <GitMerge size={15} />
              {mergeMode ? 'Cancel Merge' : 'Merge People'}
            </button>
          )}

          {consent.totalFaces > 0 && (
            <button
              onClick={handleDeleteAllFaces}
              disabled={busyAction}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold text-red-600 bg-red-50 border border-red-100 hover:bg-red-100 transition-colors"
            >
              <Trash2 size={14} />
              Clear Biometric Data
            </button>
          )}

          {!activePerson && (
            <button
              onClick={async () => {
                setBusyAction(true);
                try {
                  const res = await searchAPI.reindex();
                  toast.success(res.data?.message || 'Scan started');
                  setTimeout(() => loadPeopleAndConsent(), 4000);
                } catch {
                  toast.error('Failed to scan existing photos');
                } finally {
                  setBusyAction(false);
                }
              }}
              disabled={busyAction}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold text-gray-700 bg-white border border-gray-200 hover:bg-gray-50 transition-colors"
              title="Scan previously uploaded photos for faces & search tags"
            >
              <RefreshCw size={14} />
              Scan Existing Photos
            </button>
          )}
        </div>
      </div>

      {/* Merge Action Bar */}
      {mergeMode && !activePerson && (
        <div className="bg-indigo-50 border border-indigo-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="text-sm text-indigo-900">
            <strong>Merge Mode:</strong> Select 2 or more people below ({mergeSelectedIds.length} selected).
            {mergeSelectedIds.length >= 2 && (
              <div className="mt-2 flex items-center gap-2">
                <span className="text-xs font-semibold text-indigo-700">Keep name/profile from:</span>
                <select
                  value={mergeTargetId || mergeSelectedIds[0]}
                  onChange={(e) => setMergeTargetId(e.target.value)}
                  className="text-xs bg-white border border-indigo-200 rounded-lg px-2.5 py-1.5 font-medium text-gray-800"
                >
                  {mergeSelectedIds.map((id) => {
                    const p = people.find((item) => item._id === id);
                    return (
                      <option key={id} value={id}>
                        {p?.personName || 'Unknown'} ({p?.photoCount || 0} photos)
                      </option>
                    );
                  })}
                </select>
              </div>
            )}
          </div>
          <button
            onClick={handleMergeSubmit}
            disabled={mergeSelectedIds.length < 2 || busyAction}
            className="px-4 py-2 rounded-xl text-sm font-semibold bg-[#6c5ce7] text-white hover:bg-[#5a4bd1] disabled:opacity-50 transition-colors flex items-center gap-2"
          >
            <GitMerge size={16} />
            Merge {mergeSelectedIds.length} Groups
          </button>
        </div>
      )}

      {/* Main Content */}
      {isLoading ? (
        <div className="flex justify-center items-center h-64">
          <Loader2 className="w-8 h-8 animate-spin text-[#6c5ce7]" />
        </div>
      ) : !activePerson ? (
        /* ================= PEOPLE GRID VIEW ================= */
        people.length === 0 ? (
          <div className="text-center border border-dashed border-gray-200 rounded-3xl p-16 bg-white">
            <Users className="mx-auto text-indigo-300 mb-4" size={48} />
            <h3 className="text-xl font-bold text-gray-800">No people detected yet</h3>
            <p className="text-gray-500 mt-2 max-w-md mx-auto text-sm">
              {consent.biometricConsent
                ? 'Upload photos containing faces and PixMind will automatically extract embeddings and group matching faces here.'
                : 'Face indexing is currently disabled. Turn Face Indexing ON above to detect and group faces on new uploads.'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-5">
            {people.map((person) => {
              const isMergeSelected = mergeSelectedIds.includes(person._id);
              const isRenaming = renamingId === person._id;

              return (
                <motion.div
                  key={person._id}
                  whileHover={{ y: -3 }}
                  onClick={() => {
                    if (mergeMode) {
                      toggleMergeSelection(person._id);
                    } else if (!isRenaming) {
                      openPersonGallery(person);
                    }
                  }}
                  className={`bg-white rounded-2xl p-4 border-2 shadow-sm hover:shadow-md transition-all cursor-pointer relative group ${
                    isMergeSelected ? 'border-[#6c5ce7] bg-indigo-50/30' : 'border-gray-100'
                  }`}
                >
                  {mergeMode && (
                    <div
                      className={`absolute top-3 right-3 z-20 p-1 rounded-full ${
                        isMergeSelected ? 'bg-[#6c5ce7] text-white' : 'bg-gray-100 text-gray-400'
                      }`}
                    >
                      <CheckCircle2 size={18} />
                    </div>
                  )}

                  {/* Face Crop Thumbnail */}
                  <div className="aspect-square w-full rounded-2xl overflow-hidden bg-gray-100 mb-3 relative">
                    <AuthImage
                      src={person.sampleFaceId ? `/faces/crop/${person.sampleFaceId}` : null}
                      alt={person.personName}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      fallback={
                        <div className="w-full h-full flex items-center justify-center text-gray-300">
                          <User size={40} />
                        </div>
                      }
                    />
                    {!person.isLabeled && (
                      <span className="absolute bottom-2 left-2 bg-black/60 backdrop-blur-sm text-white text-[10px] font-semibold px-2 py-0.5 rounded-full">
                        Name?
                      </span>
                    )}
                  </div>

                  {/* Person Name / Inline Rename */}
                  {isRenaming ? (
                    <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                      <input
                        type="text"
                        value={renameValue}
                        onChange={(e) => setRenameValue(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') handleRenameSubmit(person._id);
                          if (e.key === 'Escape') setRenamingId(null);
                        }}
                        placeholder="Enter name"
                        autoFocus
                        className="w-full text-xs border border-indigo-300 rounded-lg px-2 py-1 focus:outline-none focus:ring-2 focus:ring-[#6c5ce7]/30"
                      />
                      <button
                        onClick={() => handleRenameSubmit(person._id)}
                        className="p-1 text-emerald-600 hover:bg-emerald-50 rounded"
                        title="Save"
                      >
                        <Check size={14} />
                      </button>
                      <button
                        onClick={() => setRenamingId(null)}
                        className="p-1 text-gray-400 hover:bg-gray-100 rounded"
                        title="Cancel"
                      >
                        <X size={14} />
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between gap-1">
                      <div className="min-w-0">
                        <p className="font-bold text-sm text-gray-900 truncate">{person.personName}</p>
                        <p className="text-xs text-gray-500">
                          {person.photoCount} {person.photoCount === 1 ? 'photo' : 'photos'}
                        </p>
                      </div>
                      {!mergeMode && (
                        <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              setRenamingId(person._id);
                              setRenameValue(person.isLabeled ? person.personName : '');
                            }}
                            className="p-1.5 text-gray-400 hover:text-[#6c5ce7] hover:bg-indigo-50 rounded-lg"
                            title="Rename person"
                          >
                            <Edit3 size={14} />
                          </button>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDeletePerson(person);
                            }}
                            className="p-1.5 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-lg"
                            title="Delete person face profile"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </motion.div>
              );
            })}
          </div>
        )
      ) : (
        /* ================= PERSON DETAIL GALLERY VIEW ================= */
        <div className="space-y-6">
          <div className="bg-white rounded-2xl border border-gray-100 p-4 flex flex-wrap items-center justify-between gap-4 shadow-sm">
            <div className="flex items-center gap-4">
              <div className="w-14 h-14 rounded-2xl overflow-hidden bg-gray-100 shrink-0">
                <AuthImage
                  src={activePerson.sampleFaceId ? `/faces/crop/${activePerson.sampleFaceId}` : null}
                  alt={activePerson.personName}
                  className="w-full h-full object-cover"
                />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-lg font-bold text-gray-900">{activePerson.personName}</h2>
                  <button
                    onClick={() => {
                      const next = window.prompt(
                        'Enter name for this person:',
                        activePerson.isLabeled ? activePerson.personName : ''
                      );
                      if (next && next.trim()) {
                        setRenameValue(next);
                        faceAPI
                          .renamePerson(activePerson._id, next.trim())
                          .then(() => {
                            toast.success(`Renamed to "${next.trim()}"`);
                            setActivePerson((prev) => ({ ...prev, personName: next.trim(), isLabeled: true }));
                            loadPeopleAndConsent();
                          })
                          .catch(() => toast.error('Rename failed'));
                      }
                    }}
                    className="p-1 text-gray-400 hover:text-[#6c5ce7] hover:bg-indigo-50 rounded-lg"
                    title="Rename person"
                  >
                    <Edit3 size={15} />
                  </button>
                </div>
                <p className="text-xs text-gray-500">
                  Cluster ID: <code className="text-gray-600">{activePerson._id}</code>
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {selectedFaceIds.length > 0 && (
                <button
                  onClick={handleSplitSelected}
                  disabled={busyAction}
                  className="px-4 py-2 rounded-xl text-xs font-semibold bg-amber-500 hover:bg-amber-600 text-white transition-colors flex items-center gap-1.5"
                >
                  <Scissors size={15} />
                  Split {selectedFaceIds.length} Face(s)
                </button>
              )}
              <button
                onClick={() => handleDeletePerson(activePerson)}
                disabled={busyAction}
                className="px-3.5 py-2 rounded-xl text-xs font-semibold text-red-600 bg-red-50 hover:bg-red-100 transition-colors flex items-center gap-1.5"
              >
                <Trash2 size={15} />
                Delete Person Profile
              </button>
            </div>
          </div>

          {loadingPhotos ? (
            <div className="flex justify-center py-12">
              <Loader2 className="w-7 h-7 animate-spin text-[#6c5ce7]" />
            </div>
          ) : personPhotos.length === 0 ? (
            <div className="text-center border border-dashed border-gray-200 rounded-3xl p-12 bg-white">
              <p className="text-gray-500 text-sm">No visible gallery photos left in this person group.</p>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
              {personPhotos.map((photo) => {
                const isSelected = selectedFaceIds.includes(photo.faceId);
                return (
                  <div
                    key={photo.faceId}
                    onClick={() => setLightboxPhoto(photo)}
                    className={`aspect-square rounded-2xl overflow-hidden bg-white border-2 shadow-sm relative group cursor-pointer ${
                      isSelected ? 'border-amber-500' : 'border-gray-100'
                    }`}
                  >
                    {/* Split Checkbox */}
                    <button
                      onClick={(e) => toggleFaceSelection(e, photo.faceId)}
                      className={`absolute top-2.5 left-2.5 z-20 p-1 rounded-full backdrop-blur-md transition-all ${
                        isSelected
                          ? 'bg-amber-500 text-white opacity-100'
                          : 'bg-black/40 text-white opacity-0 group-hover:opacity-100'
                      }`}
                      title="Select face to split into new group"
                    >
                      <CheckCircle2 size={18} />
                    </button>

                    {/* Face Crop Preview Badge & Reassign Button */}
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setReassignFaceItem(photo);
                        setReassignTarget('NEW');
                        setReassignNewName('');
                      }}
                      className="absolute top-2.5 right-2.5 z-20 bg-white/90 hover:bg-white text-gray-700 text-[11px] font-semibold px-2.5 py-1 rounded-full shadow-sm opacity-0 group-hover:opacity-100 transition-opacity flex items-center gap-1"
                      title="Wrong match? Move this face to another person"
                    >
                      <UserPlus size={12} />
                      Reassign
                    </button>

                    <AuthImage
                      src={photo.url}
                      alt={photo.filename}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />

                    <div className="absolute bottom-2 left-2 right-2 flex items-center justify-between pointer-events-none">
                      <div className="w-8 h-8 rounded-full overflow-hidden border-2 border-white shadow">
                        <AuthImage
                          src={`/faces/crop/${photo.faceId}`}
                          alt="Face"
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <span className="bg-black/60 backdrop-blur-sm text-white text-[10px] font-medium px-2 py-0.5 rounded-full">
                        {Math.round((photo.faceConfidence || 0) * 100)}% conf
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Reassign Face Modal */}
      <AnimatePresence>
        {reassignFaceItem && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm"
            onClick={() => setReassignFaceItem(null)}
          >
            <motion.div
              initial={{ scale: 0.95 }}
              animate={{ scale: 1 }}
              exit={{ scale: 0.95 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-white rounded-2xl p-6 w-full max-w-md shadow-2xl space-y-5"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-bold text-gray-900">Correct Face Match</h3>
                <button
                  onClick={() => setReassignFaceItem(null)}
                  className="p-1.5 rounded-full hover:bg-gray-100 text-gray-500"
                >
                  <X size={18} />
                </button>
              </div>

              <div className="flex items-center gap-4 bg-gray-50 p-3 rounded-xl">
                <div className="w-16 h-16 rounded-xl overflow-hidden bg-gray-200 shrink-0">
                  <AuthImage
                    src={`/faces/crop/${reassignFaceItem.faceId}`}
                    alt="Face crop"
                    className="w-full h-full object-cover"
                  />
                </div>
                <p className="text-xs text-gray-600">
                  Move this face detection out of <strong>{activePerson?.personName}</strong> into an existing person or a brand-new group.
                </p>
              </div>

              <div className="space-y-3">
                <label className="block text-xs font-semibold text-gray-600 uppercase">Destination Person</label>
                <select
                  value={reassignTarget}
                  onChange={(e) => setReassignTarget(e.target.value)}
                  className="w-full rounded-xl border border-gray-200 px-3 py-2.5 text-sm bg-white"
                >
                  <option value="NEW">+ Create New Person Group</option>
                  {people
                    .filter((p) => p._id !== activePerson?._id)
                    .map((p) => (
                      <option key={p._id} value={p._id}>
                        {p.personName} ({p.photoCount} photos)
                      </option>
                    ))}
                </select>

                {reassignTarget === 'NEW' && (
                  <input
                    type="text"
                    value={reassignNewName}
                    onChange={(e) => setReassignNewName(e.target.value)}
                    placeholder="Optional name (leave blank for Unknown)"
                    className="w-full rounded-xl border border-gray-200 px-3 py-2.5 text-sm"
                  />
                )}
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  onClick={() => setReassignFaceItem(null)}
                  className="px-4 py-2 text-sm font-medium text-gray-600 hover:bg-gray-100 rounded-xl"
                >
                  Cancel
                </button>
                <button
                  onClick={handleReassignSubmit}
                  disabled={busyAction}
                  className="px-4 py-2 text-sm font-semibold bg-[#6c5ce7] hover:bg-[#5a4bd1] text-white rounded-xl disabled:opacity-50"
                >
                  {busyAction ? 'Moving...' : 'Move Face'}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Photo Lightbox */}
      <PhotoModal
        photo={lightboxPhoto}
        onClose={() => setLightboxPhoto(null)}
        onNext={() => {
          const idx = personPhotos.findIndex((p) => p.faceId === lightboxPhoto?.faceId);
          if (idx !== -1 && idx < personPhotos.length - 1) setLightboxPhoto(personPhotos[idx + 1]);
        }}
        onPrev={() => {
          const idx = personPhotos.findIndex((p) => p.faceId === lightboxPhoto?.faceId);
          if (idx > 0) setLightboxPhoto(personPhotos[idx - 1]);
        }}
        hasNext={
          personPhotos.findIndex((p) => p.faceId === lightboxPhoto?.faceId) !== -1 &&
          personPhotos.findIndex((p) => p.faceId === lightboxPhoto?.faceId) < personPhotos.length - 1
        }
        hasPrev={personPhotos.findIndex((p) => p.faceId === lightboxPhoto?.faceId) > 0}
      />
    </motion.div>
  );
}
