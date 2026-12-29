// Módulo de persistencia localStorage y copias de seguridad
const STORAGE_KEYS = {
  STATS: 'aprendizaje_ingles_stats',
  STREAK: 'aprendizaje_ingles_streak',
  ERRORS: 'aprendizaje_ingles_error_bank',
  SETTINGS: 'aprendizaje_ingles_settings',
  HISTORY: 'aprendizaje_ingles_question_history_v1',
  USER_NAME: 'aprendizaje_ingles_user_name',
  PENDING_CONSULTAS: 'aprendizaje_ingles_pending_consultas',
  WRITING_DRAFTS: 'aprendizaje_ingles_writing_drafts',
  GEMINI_API_KEY: 'aprendizaje_ingles_gemini_api_key',
  GEMINI_API_USAGE: 'aprendizaje_ingles_api_usage'
};

const GEMINI_DAILY_SOFT_LIMIT = 150;

// Claves heredadas de versiones anteriores para migración transparente sin pérdida de datos
const LEGACY_STORAGE_KEYS = {
  STATS: 'sara_english_stats',
  STREAK: 'sara_english_streak',
  ERRORS: 'sara_english_error_bank',
  SETTINGS: 'sara_english_settings',
  HISTORY: 'sara_english_question_history_v1'
};

const StorageManager = {
  // ===============================
  // MIGRACIÓN AUTOMÁTICA DE DATOS
  // ===============================
  migrateLegacyStorage() {
    const keyMap = [
      [LEGACY_STORAGE_KEYS.STATS, STORAGE_KEYS.STATS],
      [LEGACY_STORAGE_KEYS.STREAK, STORAGE_KEYS.STREAK],
      [LEGACY_STORAGE_KEYS.ERRORS, STORAGE_KEYS.ERRORS],
      [LEGACY_STORAGE_KEYS.SETTINGS, STORAGE_KEYS.SETTINGS],
      [LEGACY_STORAGE_KEYS.HISTORY, STORAGE_KEYS.HISTORY]
    ];

    try {
      keyMap.forEach(([oldKey, newKey]) => {
        const existingNew = localStorage.getItem(newKey);
        const oldVal = localStorage.getItem(oldKey);
        if (existingNew === null && oldVal !== null) {
          localStorage.setItem(newKey, oldVal);
        }
      });
    } catch (e) {
      console.warn('[Storage] No se pudieron migrar las claves de localStorage:', e);
    }

    try {
      const existingSessionNew = sessionStorage.getItem(STORAGE_KEYS.HISTORY);
      const oldSessionVal = sessionStorage.getItem(LEGACY_STORAGE_KEYS.HISTORY);
      if (existingSessionNew === null && oldSessionVal !== null) {
        sessionStorage.setItem(STORAGE_KEYS.HISTORY, oldSessionVal);
      }
    } catch (e) {
      console.warn('[Storage] No se pudieron migrar las claves de sessionStorage:', e);
    }
  },
  // ===============================
  // IDENTIFICACIÓN DE USUARIO
  // ===============================
  getUserName() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.USER_NAME);
      if (!raw) return '';
      return String(raw).replace(/\s+/g, ' ').trim().slice(0, 40);
    } catch (e) {
      return '';
    }
  },

  setUserName(name) {
    const cleaned = String(name || '').replace(/\s+/g, ' ').trim().slice(0, 40);
    if (!cleaned) return '';
    try {
      localStorage.setItem(STORAGE_KEYS.USER_NAME, cleaned);
    } catch (e) {
      console.warn('[Storage] No se pudo guardar el nombre de usuario:', e);
    }
    return cleaned;
  },

  // ===============================
  // COLA OFFLINE DE CONSULTAS
  // ===============================
  getPendingConsultas() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.PENDING_CONSULTAS);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch (e) {
      return [];
    }
  },

  savePendingConsultas(list) {
    try {
      const safeList = Array.isArray(list) ? list : [];
      localStorage.setItem(STORAGE_KEYS.PENDING_CONSULTAS, JSON.stringify(safeList));
    } catch (e) {
      console.warn('[Storage] No se pudo guardar la cola de consultas:', e);
    }
  },

  enqueuePendingConsulta(payload) {
    const current = this.getPendingConsultas();
    current.push(payload);
    this.savePendingConsultas(current);
    return current.length;
  },

  // ===============================
  // AUTOGUARDADO DE BORRADORES (WRITING LAB)
  // ===============================
  getWritingDrafts() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.WRITING_DRAFTS);
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      return (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) ? parsed : {};
    } catch (e) {
      return {};
    }
  },

  getWritingDraft(draftKey) {
    if (!draftKey) return '';
    const drafts = this.getWritingDrafts();
    const entry = drafts[draftKey];
    return entry && typeof entry.text === 'string' ? entry.text : '';
  },

  saveWritingDraft(draftKey, text) {
    if (!draftKey) return;
    try {
      const drafts = this.getWritingDrafts();
      const val = String(text || '');
      if (val.trim().length === 0) {
        delete drafts[draftKey];
      } else {
        drafts[draftKey] = {
          text: val,
          updatedAt: Date.now()
        };
      }
      localStorage.setItem(STORAGE_KEYS.WRITING_DRAFTS, JSON.stringify(drafts));
    } catch (e) {
      console.warn('[Storage] No se pudo guardar el borrador de Writing:', e);
    }
  },

  clearWritingDraft(draftKey) {
    if (!draftKey) return;
    try {
      const drafts = this.getWritingDrafts();
      if (Object.prototype.hasOwnProperty.call(drafts, draftKey)) {
        delete drafts[draftKey];
        localStorage.setItem(STORAGE_KEYS.WRITING_DRAFTS, JSON.stringify(drafts));
      }
    } catch (e) {
      console.warn('[Storage] No se pudo limpiar el borrador de Writing:', e);
    }
  },

  // ===============================
  // CLAVE API DE GEMINI (SOLO EN ESTE DISPOSITIVO, FUERA DE SETTINGS/BACKUP)
  // ===============================
  getGeminiApiKey() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.GEMINI_API_KEY);
      return raw ? String(raw).trim() : '';
    } catch (e) {
      return '';
    }
  },

  setGeminiApiKey(key) {
    const cleaned = String(key || '').trim();
    if (!cleaned) {
      this.clearGeminiApiKey();
      return '';
    }
    try {
      localStorage.setItem(STORAGE_KEYS.GEMINI_API_KEY, cleaned);
    } catch (e) {
      console.warn('[Storage] No se pudo guardar la clave de Gemini:', e);
    }
    return cleaned;
  },

  clearGeminiApiKey() {
    try {
      localStorage.removeItem(STORAGE_KEYS.GEMINI_API_KEY);
    } catch (e) {
      console.warn('[Storage] No se pudo borrar la clave de Gemini:', e);
    }
  },

  // ===============================
  // CONTADOR DIARIO LOCAL DE USO DE LA API (FUERA DE SETTINGS/BACKUP)
  // ===============================
  GEMINI_DAILY_LIMIT: GEMINI_DAILY_SOFT_LIMIT,

  getLocalDateKey() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  },

  getGeminiDailyLimit() {
    return this.GEMINI_DAILY_LIMIT;
  },

  getGeminiApiUsage() {
    const today = this.getLocalDateKey();
    const limit = this.GEMINI_DAILY_LIMIT;
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.GEMINI_API_USAGE);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.date === today && typeof parsed.count === 'number' && Number.isFinite(parsed.count) && parsed.count >= 0) {
          return { date: today, count: Math.floor(parsed.count), limit };
        }
      }
      // Día nuevo o dato ausente/corrupto: reiniciar automáticamente a 0
      return { date: today, count: 0, limit };
    } catch (e) {
      console.warn('[Storage] No se pudo leer el contador diario de la API:', e);
      return { date: today, count: 0, limit };
    }
  },

  incrementGeminiApiUsage() {
    const current = this.getGeminiApiUsage();
    const next = { date: current.date, count: current.count + 1 };
    try {
      localStorage.setItem(STORAGE_KEYS.GEMINI_API_USAGE, JSON.stringify(next));
    } catch (e) {
      console.warn('[Storage] No se pudo actualizar el contador diario de la API:', e);
    }
    return { ...next, limit: this.GEMINI_DAILY_LIMIT };
  },

  hasReachedGeminiDailyLimit() {
    const usage = this.getGeminiApiUsage();
    return usage.count >= usage.limit;
  },

  // ===============================
  // CONFIGURACIÓN (Sonidos, etc)
  // ===============================
  getSettings() {
    const defaultSettings = {
      soundEnabled: true,
      hapticsEnabled: true,
      autoAdvance: false
    };
    try {
      const stored = localStorage.getItem(STORAGE_KEYS.SETTINGS);
      return stored ? { ...defaultSettings, ...JSON.parse(stored) } : defaultSettings;
    } catch (e) {
      return defaultSettings;
    }
  },

  setSettings(settings) {
    localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(settings));
  },

  // ===============================
  // RACHA DE DÍAS (STREAK)
  // ===============================
  getStreak() {
    const defaultStreak = {
      currentStreak: 0,
      bestStreak: 0,
      lastActiveDate: null
    };
    try {
      const stored = localStorage.getItem(STORAGE_KEYS.STREAK);
      return stored ? JSON.parse(stored) : defaultStreak;
    } catch (e) {
      return defaultStreak;
    }
  },

  recordActivityToday() {
    const streak = this.getStreak();
    const todayStr = new Date().toISOString().split('T')[0];

    if (!streak.lastActiveDate) {
      streak.currentStreak = 1;
      streak.bestStreak = 1;
      streak.lastActiveDate = todayStr;
    } else if (streak.lastActiveDate === todayStr) {
      // Ya activo hoy, no incrementamos racha pero aseguramos bestStreak
      streak.bestStreak = Math.max(streak.bestStreak, streak.currentStreak);
    } else {
      const lastDate = new Date(streak.lastActiveDate);
      const today = new Date(todayStr);
      const diffTime = Math.abs(today - lastDate);
      const diffDays = Math.round(diffTime / (1000 * 60 * 60 * 24));

      if (diffDays === 1) {
        // Consecutivo: incrementa
        streak.currentStreak += 1;
      } else if (diffDays > 1) {
        // Rompió la racha: reinicia a 1
        streak.currentStreak = 1;
      }
      streak.bestStreak = Math.max(streak.bestStreak, streak.currentStreak);
      streak.lastActiveDate = todayStr;
    }

    localStorage.setItem(STORAGE_KEYS.STREAK, JSON.stringify(streak));
    return streak;
  },

  // ===============================
  // ESTADÍSTICAS POR MODO
  // ===============================
  getStats() {
    const defaultStats = {
      totalAnswered: 0,
      totalCorrect: 0,
      xp: 0,
      byMode: {
        mode1: { answered: 0, correct: 0 },
        mode2: { answered: 0, correct: 0 },
        mode3: { answered: 0, correct: 0 },
        mode4: { answered: 0, correct: 0 },
        mode5: { answered: 0, correct: 0 },
        review: { answered: 0, correct: 0 }
      }
    };
    try {
      const stored = localStorage.getItem(STORAGE_KEYS.STATS);
      return stored ? { ...defaultStats, ...JSON.parse(stored) } : defaultStats;
    } catch (e) {
      return defaultStats;
    }
  },

  recordResult(modeKey, isCorrect, xpEarned = 10) {
    const stats = this.getStats();
    stats.totalAnswered += 1;
    if (isCorrect) {
      stats.totalCorrect += 1;
      stats.xp += xpEarned;
    }

    if (!stats.byMode[modeKey]) {
      stats.byMode[modeKey] = { answered: 0, correct: 0 };
    }

    stats.byMode[modeKey].answered += 1;
    if (isCorrect) {
      stats.byMode[modeKey].correct += 1;
    }

    localStorage.setItem(STORAGE_KEYS.STATS, JSON.stringify(stats));
    this.recordActivityToday();
    return stats;
  },

  // ===============================
  // BANCO DE ERRORES (ERROR BANK)
  // ===============================
  normalizeErrorId(mode, rawId) {
    if (rawId === undefined || rawId === null || rawId === '') {
      return `err_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    }
    const strId = String(rawId);
    if (mode && !strId.startsWith(`${mode}_`)) {
      return `${mode}_${strId}`;
    }
    return strId;
  },

  getErrorBank() {
    try {
      const stored = localStorage.getItem(STORAGE_KEYS.ERRORS);
      if (!stored) return [];
      const list = JSON.parse(stored);
      if (!Array.isArray(list)) return [];

      let modified = false;
      const sanitized = list.map(err => {
        if (!err || typeof err !== 'object') return err;
        const item = { ...err };

        // Migrar IDs antiguos sin prefijo de modo para evitar colisiones entre modos
        if (item.mode && item.id !== undefined && item.id !== null && !String(item.id).startsWith(`${item.mode}_`)) {
          item.id = this.normalizeErrorId(item.mode, item.id);
          modified = true;
        }

        // Corregir errores guardados antiguamente de la pregunta del hospital ("to stay in hospital")
        if (item.question && /to stay in hospital/i.test(item.question)) {
          if (item.correctAnswer && /have had to/i.test(item.correctAnswer)) {
            item.correctAnswer = 'BREAK ➔ "broke" | HAVE ➔ "had" (o "have had")';
            modified = true;
          }
          if (item.rawExercise && Array.isArray(item.rawExercise.gaps)) {
            item.rawExercise = {
              ...item.rawExercise,
              _isNormalized: false,
              gaps: item.rawExercise.gaps.map((g, idx) => {
                if (idx === 1 || /have had to|had to/i.test(g.answer || '')) {
                  modified = true;
                  return {
                    ...g,
                    infinitive: 'HAVE',
                    answer: 'had',
                    alternatives: ['had', 'have had', 'had to', 'have had to']
                  };
                }
                return g;
              })
            };
          }
        }
        return item;
      });

      if (modified) {
        localStorage.setItem(STORAGE_KEYS.ERRORS, JSON.stringify(sanitized));
      }
      return sanitized;
    } catch (e) {
      return [];
    }
  },

  addError(exerciseData) {
    const errors = this.getErrorBank();
    const normalizedId = this.normalizeErrorId(exerciseData.mode, exerciseData.id);
    const existingIndex = errors.findIndex(
      err => String(err.id) === normalizedId && err.mode === exerciseData.mode
    );

    const errorItem = {
      id: normalizedId,
      mode: exerciseData.mode,
      question: exerciseData.question,
      userAnswer: exerciseData.userAnswer,
      correctAnswer: exerciseData.correctAnswer,
      explanation: exerciseData.explanation,
      dateAdded: new Date().toISOString(),
      rawExercise: exerciseData.rawExercise || null
    };

    if (existingIndex >= 0) {
      errors[existingIndex] = errorItem;
    } else {
      errors.unshift(errorItem);
    }

    // Limit to max 100 errors to avoid storage bloat
    if (errors.length > 100) errors.pop();

    localStorage.setItem(STORAGE_KEYS.ERRORS, JSON.stringify(errors));
    return errors;
  },

  resolveError(errorId) {
    const errors = this.getErrorBank();
    const targetId = String(errorId);
    const filtered = errors.filter(err => String(err.id) !== targetId);
    localStorage.setItem(STORAGE_KEYS.ERRORS, JSON.stringify(filtered));
    return filtered;
  },

  clearErrorBank() {
    localStorage.removeItem(STORAGE_KEYS.ERRORS);
    localStorage.removeItem(LEGACY_STORAGE_KEYS.ERRORS);
  },

  // ===============================
  // EXPORTAR / IMPORTAR BACKUP (JSON)
  // ===============================
  exportProgress() {
    const backupData = {
      version: '1.0',
      exportDate: new Date().toISOString(),
      userName: this.getUserName(),
      stats: this.getStats(),
      streak: this.getStreak(),
      errors: this.getErrorBank(),
      settings: this.getSettings()
    };

    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(backupData, null, 2));
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute("href", dataStr);
    downloadAnchor.setAttribute("download", `progreso_aprendizaje_ingles_${new Date().toISOString().split('T')[0]}.json`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
  },

  importProgress(jsonString) {
    try {
      const data = JSON.parse(jsonString);
      if (data.userName) this.setUserName(data.userName);
      if (data.stats) localStorage.setItem(STORAGE_KEYS.STATS, JSON.stringify(data.stats));
      if (data.streak) localStorage.setItem(STORAGE_KEYS.STREAK, JSON.stringify(data.streak));
      if (data.errors) localStorage.setItem(STORAGE_KEYS.ERRORS, JSON.stringify(data.errors));
      if (data.settings) localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(data.settings));
      return { success: true };
    } catch (err) {
      console.error('Error importing progress:', err);
      return { success: false, error: err.message };
    }
  },

  resetAllProgress() {
    localStorage.removeItem(STORAGE_KEYS.STATS);
    localStorage.removeItem(STORAGE_KEYS.STREAK);
    localStorage.removeItem(STORAGE_KEYS.ERRORS);
    localStorage.removeItem(LEGACY_STORAGE_KEYS.STATS);
    localStorage.removeItem(LEGACY_STORAGE_KEYS.STREAK);
    localStorage.removeItem(LEGACY_STORAGE_KEYS.ERRORS);
  }
};

// Ejecutar migración automática al cargar el módulo
StorageManager.migrateLegacyStorage();
window.StorageManager = StorageManager;
