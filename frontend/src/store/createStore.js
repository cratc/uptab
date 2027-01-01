/** 装配共享状态和显式依赖；业务模块不互相导入，也不读取此入口。 */
import { createBackupStore } from './backup.js'
import { createRecoveryStore } from './recovery.js'
import { createBulkStore } from './bulk.js'
import { createBookmarksStore } from './bookmarks.js'
import { effectScope, onScopeDispose } from 'vue'
import { createState } from './state.js'
import { createSyncStore } from './sync.js'
import { createSettingsStore } from './settings.js'
import { createMarketStore } from './market.js'
import { createLibrarySourceStore } from './library-source.js'
import { createWallpapersStore } from './wallpapers.js'
import { createSelectorsStore } from './selectors.js'
import { createNotesStore } from './notes.js'
import { createPagesStore } from './pages.js'
import { createSessionStore } from './session.js'
import { createUiStore } from './ui.js'
import { createItemsStore } from './items.js'
import { createWidgetsStore } from './widgets.js'
import { createTransferStore } from './transfer.js'
import { createAppearanceStore } from './appearance.js'

export function createStore({ remoteApi, localApi, guest = false }) {
  const scope = effectScope(true)
  const store = scope.run(() => {
    const runtime = { api: guest ? localApi : remoteApi, localApi, remoteApi, dataEpoch: 0, sessionEpoch: 0 }
    onScopeDispose(() => { runtime.dataEpoch++; runtime.sessionEpoch++ })
    const state = createState()

    const { retryFailures, dismissFailures, say, queueRetry, clearFailure } = createSyncStore({ runtime, state })

    const {
      setSetting, resetSettingKeys, resetIconSettings, resetSearchSettings, resetClockSettings, resetWallpaperSettings,
      resetDockSettings, openSettings, closeSettings, resetSettingsSession,
    } = createSettingsStore({ runtime, state, queueRetry })

    const {
      openMarket, closeMarket, setMarketSection, prepareMarket, loadCategories, loadSites, gotoSitesPage, submitToUserlib,
    } = createMarketStore({ runtime, state, say, queueRetry })

    const {
      loadAccountWallpapers, uploadAccountWallpaper, removeAccountWallpaper,
      CUSTOM_WALLPAPER_LIMIT, CUSTOM_WALLPAPER_MAX, loadWallpapers, applyWallpaper, clearWallpaper,
      resolveWallpaperUrl, loadCustomWallpapers, uploadCustomWallpaper, removeCustomWallpaper,
      clearCustomWallpapers, applyCustomWallpaper, pickRandomWallpaper, shuffleWallpaper, hasWallpaper,
      downloadWallpaper,
    } = createWallpapersStore({ runtime, state, say, setSetting })

    const { itemById } = createSelectorsStore({ state })

    const {
      openNoteWindow, closeNoteWindow, setNoteMode, selectNote, noteWindowItem, noteWindowNotes, activeNote,
      ensureNotes, loadNotes, createNote, setNoteDraft, saveNote, toggleNoteChecked, removeNote,
      resetNoteJobs, touchNotes, forgetNoteJob,
    } = createNotesStore({ runtime, state, itemById, say, clearFailure, queueRetry })

    const {
      rememberPage, saveScrollTop, restoreScrollTop, selectPage, openPageDialog, closePageDialog,
      savePageDialog, movePage, deletePage, goPage, currentPage, marketPage, bootPageId,
    } = createPagesStore({ runtime, state, say, clearFailure, queueRetry })

    const {
      boot,
    } = createSessionStore({ runtime, state, resetSettingsSession, resetNoteJobs, bootPageId, loadCustomWallpapers, loadAccountWallpapers })

    const { openLink, openMenu, closeMenu, confirmBox, askConfirm, runConfirm, closeConfirm } = createUiStore({ state })

    const {
      addLibrarySite, addPrivateSite, removeItem, deleteItems, undoLast, dismissUndo, enterSelection,
      exitSelection, toggleSelect, commitSelection, selectedItems, updateItemSize, openEditor, closeEditor,
      saveItemEdit, editTarget, oneClickOpen, dissolveFolder, addToDock, handleDrop, moveItem, layoutFree,
      placeFreeItem, mergeIntoFolder, openFolder, closeFolder, gridTiles, dockTiles, childrenByParent,
      openFolderItem, openFolderChildren, createItem, targetPageId, applyPatch,
    } = createItemsStore({ runtime, state, clearFailure, say, queueRetry, touchNotes, forgetNoteJob, closeNoteWindow, closeMenu, itemById })

    const {
      addWidget, loadWidgetCounts, widgetDataOf, loadWidgetData, openWidgetSettings, closeWidgetSettings,
      widgetEditTarget, saveWidgetConfig, loadHotSources, hotOverrides, hotEnabledSources, hotSourceOn,
      setHotSourceOn,
    } = createWidgetsStore({ runtime, state, createItem, targetPageId, itemById, applyPatch, clearFailure, say, queueRetry, setSetting })

    const { exportData, importData } = createTransferStore({ runtime, state, say, resetNoteJobs, queueRetry })

    const { labelHidden, dockTintName, dockTintColors, dockGlassClass, cssVars } = createAppearanceStore({ state })

    const backup = createBackupStore({ runtime, state, boot, say })
    const recovery = createRecoveryStore({ runtime, state, boot, setNoteDraft, openNoteWindow, loadNotes, createNote, saveNote, setSetting, say })
    const bulk = createBulkStore({ runtime, state, say, resetNoteJobs })
    const bookmarks = createBookmarksStore({ runtime, state, say })
    const librarySource = createLibrarySourceStore({ runtime, state, say })
    return {
      ...backup, ...recovery, ...bookmarks, ...bulk, ...librarySource,
      loadAccountWallpapers, uploadAccountWallpaper, removeAccountWallpaper,
      CUSTOM_WALLPAPER_LIMIT, CUSTOM_WALLPAPER_MAX, boot, setSetting, resetSettingKeys, resetIconSettings,
      resetSearchSettings, resetClockSettings, resetWallpaperSettings, resetDockSettings, openLink,
      rememberPage, saveScrollTop, restoreScrollTop, selectPage, openSettings, closeSettings, openMarket,
      closeMarket, setMarketSection, prepareMarket, loadCategories, loadSites, gotoSitesPage, addLibrarySite,
      addPrivateSite, removeItem, deleteItems, undoLast, dismissUndo, enterSelection, exitSelection,
      toggleSelect, commitSelection, selectedItems, openMenu, closeMenu, confirmBox, askConfirm,
      runConfirm, closeConfirm, updateItemSize, openEditor, closeEditor, saveItemEdit, editTarget,
      oneClickOpen, dissolveFolder, addToDock, openPageDialog, closePageDialog, savePageDialog, movePage,
      deletePage, goPage, handleDrop, moveItem, layoutFree, placeFreeItem, mergeIntoFolder, openFolder,
      closeFolder, addWidget, loadWidgetCounts, widgetDataOf, loadWidgetData, openWidgetSettings,
      closeWidgetSettings, widgetEditTarget, saveWidgetConfig, openNoteWindow, closeNoteWindow,
      setNoteMode, selectNote, noteWindowItem, noteWindowNotes, activeNote, ensureNotes, loadNotes,
      createNote, setNoteDraft, saveNote, toggleNoteChecked, removeNote, loadWallpapers, loadHotSources,
      hotOverrides, hotEnabledSources, hotSourceOn, setHotSourceOn, applyWallpaper, clearWallpaper,
      resolveWallpaperUrl, loadCustomWallpapers, uploadCustomWallpaper, removeCustomWallpaper,
      clearCustomWallpapers, applyCustomWallpaper, pickRandomWallpaper, shuffleWallpaper, hasWallpaper,
      downloadWallpaper, exportData, importData, submitToUserlib, retryFailures, dismissFailures, say,
      currentPage, marketPage, gridTiles, dockTiles, childrenByParent, openFolderItem, openFolderChildren,
      labelHidden, dockTintName, dockTintColors, dockGlassClass, cssVars, state,
    }
  })
  return { ...store, dispose: () => scope.stop() }
}
