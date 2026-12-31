import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Search as SearchIcon,
  Sparkles,
  Tag,
  User,
  Calendar,
  RefreshCw,
  Loader2,
  X,
  Image as ImageIcon,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { searchAPI, faceAPI } from '../../services/api';
import AuthImage from '../../components/ui/AuthImage';
import PhotoModal from '../../components/ui/PhotoModal';

const SUGGESTION_QUERIES = [
  'sunset',
  'smiling person',
  'documents and ID card',
  'outdoor nature',
  'car or bike',
  'food',
];

export default function Search() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialQuery = searchParams.get('q') || '';

  const [queryInput, setQueryInput] = useState(initialQuery);
  const [selectedPersonId, setSelectedPersonId] = useState('');
  const [selectedTag, setSelectedTag] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  const [results, setResults] = useState([]);
  const [tags, setTags] = useState([]);
  const [people, setPeople] = useState([]);
  const [aiSemanticActive, setAiSemanticActive] = useState(true);
  const [isSearching, setIsSearching] = useState(false);
  const [isReindexing, setIsReindexing] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [selectedPhoto, setSelectedPhoto] = useState(null);

  const loadFilterOptions = async () => {
    try {
      const [tagsRes, peopleRes] = await Promise.all([searchAPI.getTags(), faceAPI.getPeople()]);
      if (tagsRes.data?.success) setTags(tagsRes.data.data || []);
      if (peopleRes.data?.success) setPeople(peopleRes.data.data || []);
    } catch {
      // Non-fatal
    }
  };

  const executeSearch = async (overrides = {}) => {
    const qVal = overrides.q !== undefined ? overrides.q : queryInput;
    const personVal = overrides.personId !== undefined ? overrides.personId : selectedPersonId;
    const tagVal = overrides.tag !== undefined ? overrides.tag : selectedTag;
    const fromVal = overrides.from !== undefined ? overrides.from : fromDate;
    const toVal = overrides.to !== undefined ? overrides.to : toDate;

    setIsSearching(true);
    setHasSearched(true);
    try {
      const params = {};
      if (qVal.trim()) params.q = qVal.trim();
      if (personVal) params.personId = personVal;
      if (tagVal) params.tag = tagVal;
      if (fromVal) params.from = fromVal;
      if (toVal) params.to = toVal;

      const res = await searchAPI.search(params);
      if (res.data?.success) {
        setResults(res.data.data || []);
        setAiSemanticActive(Boolean(res.data.aiSemanticActive || !qVal.trim()));
      }
    } catch (error) {
      console.error('Search failed:', error);
      toast.error('Search failed. Please verify backend & AI services are running.');
    } finally {
      setIsSearching(false);
    }
  };

  useEffect(() => {
    loadFilterOptions();
  }, []);

  // Re-run search when URL ?q= changes (e.g., submitted from Dashboard header search bar)
  useEffect(() => {
    const urlQuery = searchParams.get('q') || '';
    setQueryInput(urlQuery);
    executeSearch({ q: urlQuery });
  }, [searchParams]);

  // Listen for deletions / vaulting from PhotoModal
  useEffect(() => {
    const handlePhotoDeleted = (e) => {
      const deletedIds = e.detail || [];
      setResults((prev) => prev.filter((p) => !deletedIds.includes(p._id)));
    };
    const handlePhotoVaulted = (e) => {
      const vaultedId = e.detail;
      setResults((prev) => prev.filter((p) => p._id !== vaultedId));
    };
    window.addEventListener('photoDeleted', handlePhotoDeleted);
    window.addEventListener('photoVaulted', handlePhotoVaulted);
    return () => {
      window.removeEventListener('photoDeleted', handlePhotoDeleted);
      window.removeEventListener('photoVaulted', handlePhotoVaulted);
    };
  }, []);

  const handleSubmit = (e) => {
    e.preventDefault();
    const trimmed = queryInput.trim();
    if (trimmed) {
      setSearchParams({ q: trimmed });
    } else {
      setSearchParams({});
      executeSearch({ q: '' });
    }
  };

  const handleClearFilters = () => {
    setQueryInput('');
    setSelectedPersonId('');
    setSelectedTag('');
    setFromDate('');
    setToDate('');
    setSearchParams({});
    executeSearch({ q: '', personId: '', tag: '', from: '', to: '' });
  };

  const handleReindex = async () => {
    setIsReindexing(true);
    try {
      const res = await searchAPI.reindex();
      if (res.data?.success) {
        toast.success(res.data.message);
        setTimeout(() => {
          loadFilterOptions();
          executeSearch();
        }, 4000);
      }
    } catch {
      toast.error('Failed to trigger photo indexing');
    } finally {
      setIsReindexing(false);
    }
  };

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="max-w-6xl mx-auto space-y-6 pb-20">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight flex items-center gap-3 text-gray-900">
            <span className="p-2 bg-indigo-100 text-[#6c5ce7] rounded-xl">
              <Sparkles className="w-7 h-7" />
            </span>
            AI Semantic Search
          </h1>
          <p className="text-gray-500 text-sm mt-1">
            Search your gallery using natural language (CLIP), detected objects (YOLO), people, or dates. Private vault and trashed photos are excluded.
          </p>
        </div>

        <button
          onClick={handleReindex}
          disabled={isReindexing}
          className="flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold bg-white border border-gray-200 text-gray-700 hover:bg-gray-50 transition-colors disabled:opacity-60 self-start sm:self-auto"
          title="Index existing uploaded photos for AI Search & People grouping"
        >
          <RefreshCw size={14} className={isReindexing ? 'animate-spin' : ''} />
          {isReindexing ? 'Indexing...' : 'Re-index Existing Photos'}
        </button>
      </div>

      {/* Main Search Box */}
      <form onSubmit={handleSubmit} className="bg-white p-4 rounded-2xl border border-gray-100 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <SearchIcon className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
            <input
              type="text"
              value={queryInput}
              onChange={(e) => setQueryInput(e.target.value)}
              placeholder='Try "smiling person", "sunset beach", "red shirt", or a person name...'
              className="w-full h-12 pl-11 pr-10 rounded-xl bg-gray-50 border border-gray-200 text-sm text-gray-900 focus:bg-white focus:border-[#6c5ce7] focus:ring-2 focus:ring-[#6c5ce7]/20 outline-none transition-all"
            />
            {queryInput && (
              <button
                type="button"
                onClick={() => setQueryInput('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
              >
                <X size={16} />
              </button>
            )}
          </div>
          <button
            type="submit"
            disabled={isSearching}
            className="h-12 px-6 rounded-xl bg-[#6c5ce7] hover:bg-[#5a4bd1] text-white font-semibold text-sm shadow-sm transition-colors disabled:opacity-60 flex items-center justify-center gap-2"
          >
            {isSearching ? <Loader2 size={16} className="animate-spin" /> : <SearchIcon size={16} />}
            Search
          </button>
        </div>

        {/* Filters Row */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
          <div className="flex items-center gap-2 bg-gray-50 px-3 py-2 rounded-xl border border-gray-200">
            <User size={15} className="text-gray-400 shrink-0" />
            <select
              value={selectedPersonId}
              onChange={(e) => {
                const val = e.target.value;
                setSelectedPersonId(val);
                executeSearch({ personId: val });
              }}
              className="bg-transparent text-xs font-medium text-gray-700 w-full outline-none"
            >
              <option value="">All People</option>
              {people.map((p) => (
                <option key={p._id} value={p._id}>
                  {p.personName} ({p.photoCount})
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2 bg-gray-50 px-3 py-2 rounded-xl border border-gray-200">
            <Tag size={15} className="text-gray-400 shrink-0" />
            <select
              value={selectedTag}
              onChange={(e) => {
                const val = e.target.value;
                setSelectedTag(val);
                executeSearch({ tag: val });
              }}
              className="bg-transparent text-xs font-medium text-gray-700 w-full outline-none"
            >
              <option value="">All Detected Objects</option>
              {tags.map((t) => (
                <option key={t.tag} value={t.tag}>
                  {t.tag} ({t.count})
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2 bg-gray-50 px-3 py-2 rounded-xl border border-gray-200">
            <Calendar size={15} className="text-gray-400 shrink-0" />
            <input
              type="date"
              value={fromDate}
              onChange={(e) => {
                const val = e.target.value;
                setFromDate(val);
                executeSearch({ from: val });
              }}
              className="bg-transparent text-xs font-medium text-gray-700 w-full outline-none"
              title="From date"
            />
          </div>

          <div className="flex items-center gap-2">
            <div className="flex items-center gap-2 bg-gray-50 px-3 py-2 rounded-xl border border-gray-200 flex-1">
              <Calendar size={15} className="text-gray-400 shrink-0" />
              <input
                type="date"
                value={toDate}
                onChange={(e) => {
                  const val = e.target.value;
                  setToDate(val);
                  executeSearch({ to: val });
                }}
                className="bg-transparent text-xs font-medium text-gray-700 w-full outline-none"
                title="To date"
              />
            </div>
            {(queryInput || selectedPersonId || selectedTag || fromDate || toDate) && (
              <button
                type="button"
                onClick={handleClearFilters}
                className="px-3 py-2 rounded-xl text-xs font-semibold text-gray-600 bg-gray-100 hover:bg-gray-200 transition-colors"
              >
                Reset
              </button>
            )}
          </div>
        </div>

        {/* Example Suggestions & Top Detected Object Chips */}
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <span className="text-[11px] font-semibold text-gray-400 uppercase tracking-wider">Try:</span>
          {SUGGESTION_QUERIES.map((chip) => (
            <button
              key={chip}
              type="button"
              onClick={() => {
                setQueryInput(chip);
                setSearchParams({ q: chip });
              }}
              className="text-xs px-2.5 py-1 rounded-full bg-indigo-50 text-[#6c5ce7] hover:bg-indigo-100 font-medium transition-colors"
            >
              {chip}
            </button>
          ))}

          {tags.slice(0, 8).map((t) => (
            <button
              key={t.tag}
              type="button"
              onClick={() => {
                const next = selectedTag === t.tag ? '' : t.tag;
                setSelectedTag(next);
                executeSearch({ tag: next });
              }}
              className={`text-xs px-2.5 py-1 rounded-full border font-medium transition-colors ${
                selectedTag === t.tag
                  ? 'bg-gray-900 text-white border-gray-900'
                  : 'bg-gray-50 text-gray-600 border-gray-200 hover:bg-gray-100'
              }`}
            >
              #{t.tag} ({t.count})
            </button>
          ))}
        </div>
      </form>

      {/* Fallback Banner if CLIP text encoder was unreachable */}
      {hasSearched && queryInput.trim() && !aiSemanticActive && (
        <div className="bg-amber-50 border border-amber-200 text-amber-800 text-xs px-4 py-2.5 rounded-xl">
          AI semantic query encoder could not be reached — showing keyword, object tag, person name, and metadata matches.
        </div>
      )}

      {/* Results Header */}
      {hasSearched && !isSearching && (
        <div className="flex items-center justify-between text-sm text-gray-600">
          <span>
            Showing <strong>{results.length}</strong> {results.length === 1 ? 'result' : 'results'}
          </span>
        </div>
      )}

      {/* Results Grid */}
      {isSearching ? (
        <div className="flex justify-center items-center py-20">
          <Loader2 className="w-8 h-8 animate-spin text-[#6c5ce7]" />
        </div>
      ) : results.length === 0 ? (
        <div className="text-center border border-dashed border-gray-200 rounded-3xl p-16 bg-white">
          <ImageIcon className="mx-auto text-indigo-300 mb-4" size={48} />
          <h3 className="text-xl font-bold text-gray-800">No matching photos found</h3>
          <p className="text-gray-500 mt-2 max-w-md mx-auto text-sm">
            Try another natural-language query or click <strong>Re-index Existing Photos</strong> above if older uploads haven't been analyzed with CLIP &amp; YOLO yet.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-5">
          {results.map((photo) => (
            <motion.div
              key={photo._id}
              whileHover={{ y: -3 }}
              onClick={() => setSelectedPhoto(photo)}
              className="bg-white rounded-2xl overflow-hidden border border-gray-100 shadow-sm hover:shadow-lg transition-all cursor-pointer group flex flex-col"
            >
              <div className="aspect-square relative bg-gray-100 overflow-hidden">
                <AuthImage
                  src={photo.url}
                  alt={photo.filename}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                />
                {photo.matchedReasons && photo.matchedReasons.length > 0 && (
                  <div className="absolute bottom-2 left-2 right-2 flex flex-wrap gap-1 pointer-events-none">
                    {photo.matchedReasons.slice(0, 2).map((reason, idx) => (
                      <span
                        key={idx}
                        className="bg-black/65 backdrop-blur-sm text-white text-[10px] font-medium px-2 py-0.5 rounded-full truncate max-w-full"
                      >
                        {reason}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {photo.aiTags && photo.aiTags.length > 0 && (
                <div className="p-2.5 flex flex-wrap gap-1 bg-white">
                  {photo.aiTags.slice(0, 3).map((tag) => (
                    <span
                      key={tag}
                      className="text-[10px] font-medium bg-indigo-50 text-[#6c5ce7] px-2 py-0.5 rounded-md"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              )}
            </motion.div>
          ))}
        </div>
      )}

      {/* Lightbox */}
      <PhotoModal
        photo={selectedPhoto}
        onClose={() => setSelectedPhoto(null)}
        onNext={() => {
          const idx = results.findIndex((p) => p._id === selectedPhoto?._id);
          if (idx !== -1 && idx < results.length - 1) setSelectedPhoto(results[idx + 1]);
        }}
        onPrev={() => {
          const idx = results.findIndex((p) => p._id === selectedPhoto?._id);
          if (idx > 0) setSelectedPhoto(results[idx - 1]);
        }}
        hasNext={results.findIndex((p) => p._id === selectedPhoto?._id) !== -1 && results.findIndex((p) => p._id === selectedPhoto?._id) < results.length - 1}
        hasPrev={results.findIndex((p) => p._id === selectedPhoto?._id) > 0}
      />
    </motion.div>
  );
}
