/**
 * useMusicSource — 音乐数据源抽象层
 *
 * 通过 app.config.ts 中的 music.source 配置切换：
 *   'local'  → 仅 musicPlaylist.ts 本地数据
 *   'api'    → 仅音乐平台 API（netease / qq）
 *   'hybrid' → 本地 + 云端混合（按 music.enableLocal / music.enableApi 子开关合并）
 *
 * 合并规则：
 *   - 两路同时成功 → 按 music.mergeOrder 拼接（默认 local 在前）
 *   - 一路失败 → 静默回退到另一路，错误进 console.warn
 *   - 同时关（enableLocal=false && enableApi=false）→ 返回空歌单
 *   - local 歌单 id 自动加 'local:' 前缀，api 歌单加 'api:<provider>:' 前缀，避免混合 id 冲突
 *
 * 设计要点：
 *   - fetchPlaylists() 只拉歌单元信息（id/name/cover/desc/歌曲 mid+title+artist）；
 *     真正的 url/lrc 在用户点播时由 resolveSongUrl/fetchLyric 按需拉取，避免被限流。
 *   - QQ 音乐天然支持 CORS，可直接 $fetch；网易云需用户自部署后端代理。
 *
 * QQ provider 实现：仅支持 'jsososo'（https://github.com/jsososo/QQMusicApi，
 * 本项目部署在 qq.music.api.wxuyu.top）。旧 ygking/sansenjian 实现已于
 * 2026-08 完全删除。
 *
 * 重要：jsososo 后端的 /song/urls 需要 vip cookie 才能拿到播放链接，当前服务器未配置
 *       可用 cookie，因此本项目走 jsososo 时**无法播放**。等解灰代理部署后即恢复。
 */
import type {
  ApiSongRef,
  MusicApiConfig,
  MusicApiConfigNested,
  MusicDataSource,
  NeteaseApiConfig,
  NeteaseLevel,
  Playlist,
  PlaylistConfig,
  QQApiConfig,
  QQQuality,
  Song,
} from '~/types/music'
import { localPlaylists } from '~/data/musicPlaylist'
import { fetchUnblockUrl } from '~/composables/useMusicUnblock'

// ============================================================================
// 通用工具
// ============================================================================

/** 给歌单 id 加前缀，避免混合时冲突 */
function prefixPlaylistId(provider: string, playlist: Playlist): Playlist {
  const prefix = `${provider}:`
  if (playlist.id.startsWith(prefix)) return playlist
  return {
    ...playlist,
    id: prefix + playlist.id,
    songs: playlist.songs.map(s => ({
      ...s,
      id: prefix + s.id,
    })),
  }
}

/** 从带前缀的 songId 解析出 ApiSongRef */
function parseApiRef(songId: string): ApiSongRef | null {
  // 形如 'api:netease:12345' / 'api:qq:0039MnYb0qxYhV' / 双层 'api:api:qq:...'（hybrid 模式）
  const m = /^(?:api:)?api:(netease|qq|spotify):(.+)$/.exec(songId)
  if (!m) return null
  return { provider: m[1] as ApiSongRef['provider'], externalId: m[2] }
}

/** 构造带前缀的 id */
function makeApiSongId(provider: ApiSongRef['provider'], externalId: string): string {
  return `api:${provider}:${externalId}`
}

/**
 * 用 app.config.ts 中定义的元数据覆盖 API 返回的 Playlist。
 * 覆盖规则（name/desc/cover/author）：
 *   - meta 中留空/undefined → 保留 API 返回值
 *   - meta 中为空字符串 → 保留 API 返回值（避免误清空）
 *   - meta 中为非空字符串 → 覆盖 API 返回值
 * disabled=true 的歌单会返回 null（被上拉取后过滤）
 */
function applyMetaOverrides(playlist: Playlist, meta?: PlaylistConfig): Playlist {
  if (!meta) return playlist
  return {
    ...playlist,
    name: (meta.name && meta.name.trim()) ? meta.name : playlist.name,
    desc: (meta.desc && meta.desc.trim()) ? meta.desc : playlist.desc,
    cover: (meta.cover && meta.cover.trim()) ? meta.cover : playlist.cover,
  }
}

/** 兜底：清空（不抛错） */
async function silentEmpty<T>(reason: string): Promise<T> {
  console.warn(`[useMusicSource] ${reason}`)
  return [] as unknown as T
}

// ============================================================================
// 本地数据源
// ============================================================================

const localSource: MusicDataSource = {
  async fetchPlaylists(): Promise<Playlist[]> {
    return localPlaylists
  },
  async resolveSongUrl(songId: string): Promise<string> {
    // 混合模式下，songId 可能带 'local:' 前缀，需剥离
    const cleanId = songId.replace(/^local:/, '')
    // 本地模式：直接返回 songId（就是 url）
    return cleanId
  },
  async fetchLyric(_songId: string): Promise<string> {
    return ''
  },
  async resolveCover(songId: string): Promise<string> {
    // 本地模式下 cover 已在 song.cover 中填了真实路径；为了不依赖外部 store，
    // 调用方应直接用 song.cover。这里返回空字符串作为兑底。
    // 需要实际 URL 时，调用方可在 globalPlaylist 中查。
    const cleanId = songId.replace(/^local:/, '')
    // 试从 localPlaylists 中查
    for (const p of localPlaylists) {
      const s = p.songs.find(x => x.id === cleanId)
      if (s) return s.cover ?? ''
    }
    return ''
  },
}

// ============================================================================
// 网易云 provider
// ============================================================================

const DEFAULT_NETEASE_LEVEL: NeteaseLevel = 'exhigh'

/**
 * 拉取单个歌单的所有歌曲详情
 * 网易云歌单详情只返回部分 tracks，需要 trackIds 拉全后再 /song/detail 一次
 *
 * @param meta 来自 app.config.ts 的歌单元数据（可选），用于覆盖 API 返回的 name/desc/cover
 */
async function fetchNeteasePlaylist(
  baseUrl: string,
  playlistId: string,
  cookie?: string,
  meta?: PlaylistConfig,
): Promise<Playlist | null> {
  try {
    const detailUrl = `${baseUrl.replace(/\/$/, '')}/playlist/detail?id=${encodeURIComponent(playlistId)}`
    const detail = await $fetch<any>(detailUrl, { headers: cookie ? { cookie } : {} })
    const pl = detail?.playlist
    if (!pl) return null

    // 拿全部 trackIds（歌单详情只返回部分 tracks，trackIds 是全的）
    const trackIds: number[] = Array.isArray(pl.trackIds) ? pl.trackIds.map((t: any) => t.id) : []
    if (trackIds.length === 0) {
      return applyMetaOverrides({
        id: playlistId,
        name: pl.name ?? '网易云歌单',
        cover: pl.coverImgUrl ? `${pl.coverImgUrl}?param=300y300` : '',
        desc: pl.description ?? '',
        songs: [],
      }, meta)
    }

    // 批量查歌曲详情（每次最多 100 个 id；这里 50/批较稳）
    const batchSize = 50
    const songs: Song[] = []
    for (let i = 0; i < trackIds.length; i += batchSize) {
      const batch = trackIds.slice(i, i + batchSize).join(',')
      const songUrl = `${baseUrl.replace(/\/$/, '')}/song/detail?ids=${batch}`
      const resp = await $fetch<any>(songUrl, { headers: cookie ? { cookie } : {} })
      const list: any[] = resp?.songs ?? []
      for (const s of list) {
        songs.push(mapNeteaseSong(s))
      }
    }

    return applyMetaOverrides({
      id: playlistId,
      name: pl.name ?? '网易云歌单',
      cover: pl.coverImgUrl ? `${pl.coverImgUrl}?param=300y300` : '',
      desc: pl.description ?? '',
      songs,
    }, meta)
  }
  catch (e) {
    console.warn(`[useMusicSource] 网易云歌单 ${playlistId} 拉取失败:`, e)
    return null
  }
}

/** 网易云 /song/detail 单曲 → 本地 Song（url/lrc 不在这里取） */
function mapNeteaseSong(s: any): Song {
  const id = String(s.id)
  return {
    id: makeApiSongId('netease', id),
    title: s.name ?? '',
    artist: Array.isArray(s.ar) ? s.ar.map((a: any) => a.name).filter(Boolean).join(' / ') : '',
    album: s.al?.name ?? '',
    cover: s.al?.picUrl ? `${s.al.picUrl}?param=300y300` : '',
    duration: Math.floor((s.dt ?? 0) / 1000),
    url: '', // 懒加载：resolveSongUrl 时再填
    lrc: '', // 懒加载：fetchLyric 时再填
  }
}

/** 网易云 /song/url/v1?level=... → 真实 url */
async function resolveNeteaseUrl(baseUrl: string, externalId: string, level: NeteaseLevel, cookie?: string): Promise<string> {
  const url = `${baseUrl.replace(/\/$/, '')}/song/url/v1?id=${encodeURIComponent(externalId)}&level=${level}`
  const resp = await $fetch<any>(url, { headers: cookie ? { cookie } : {} })
  const item = resp?.data?.[0]
  return item?.url ?? ''
}

/** 网易云 /lyric → LRC 文本（不取逐字） */
async function fetchNeteaseLyric(baseUrl: string, externalId: string, cookie?: string): Promise<string> {
  const url = `${baseUrl.replace(/\/$/, '')}/lyric?id=${encodeURIComponent(externalId)}`
  const resp = await $fetch<any>(url, { headers: cookie ? { cookie } : {} })
  return resp?.lrc?.lyric ?? ''
}

// ============================================================================
// QQ provider — type: 'jsososo'（默认；QQMusicApi https://github.com/jsososo/QQMusicApi）
// ============================================================================
// 实际响应结构（基于 https://qq.music.api.wxuyu.top 真实验证 2026-07-31）：
//   GET /songlist?id=<disstid>
//     顶层：{ result: 100, data: <歌单元信息> }
//     data 直接平铺：{ dissname, logo, desc, songnum, singerid, singermid, nick,
//                      songlist:[{songmid, songname, singer:[{id,mid,name}],
//                                 albumname, albummid, interval, strMediaMid,
//                                 size128, size320, sizeape, sizeflac, pay, ...}] }
//
//   GET /song/urls?id=<songmid1,songmid2,...>      ⚠️ 需要 vip cookie 才能拿到 URL
//     顶层：{ result: 200, errMsg: '...' } —— 当前后端未配 cookie 时所有 URL 拿不到
//     有 cookie 时：{ result: 100, data: { '<songmid>': '<url>', ... } }
//
//   GET /lyric?songmid=<songmid>
//     顶层：{ result: 100, data: { retcode, code, subcode, lyric, trans } }
//     lyric 已是 LRC 文本（README 说 base64 但实际已解码）
//     trans 是翻译（可选，base64 解码后）
//
//   GET /song?songmid=<songmid>
//     顶层：{ result: 100, data: { info, extras, track_info } }
//     track_info.album.mid 用于拼封面 URL：
//       `https://y.gtimg.cn/music/photo_new/T002R300x300M000${albummid}.jpg`
//
// 字段映射（jsososo 后端）：
//   - 歌曲 ID：`songmid`（重要，非 `mid`，部分接口 mid 为空）
//   - 歌曲标题：`songname`
//   - 歌单名：`dissname`
//   - 歌单封面：`logo`（qpic.y.qq.com/.../300 直链）
//   - 专辑：`albumname` + `albummid`（拼 T002R300x300M000${albummid}.jpg）

const DEFAULT_QQ_BASE_JSOSOSO = 'https://qq.music.api.wxuyu.top'
const DEFAULT_QQ_QUALITY: QQQuality = '320'

/** 专辑封面 URL 模板（QQ 官方图片服务器） */
function buildQQAlbumCoverUrl(albumMid: string, size: '300' | '500' = '300'): string {
  if (!albumMid) return ''
  return `https://y.gtimg.cn/music/photo_new/T002R${size}x${size}M000${albumMid}.jpg`
}

/** 拉取单个 jsososo QQ 歌单 → 本地 Playlist */
async function fetchQQPlaylistJsososo(
  baseUrl: string,
  playlistId: number | string,
  meta?: PlaylistConfig,
): Promise<Playlist | null> {
  try {
    const url = `${baseUrl.replace(/\/$/, '')}/songlist?id=${encodeURIComponent(String(playlistId))}`
    const resp = await $fetch<any>(url)
    if (resp?.result !== undefined && resp.result !== 100) {
      console.warn(`[useMusicSource] jsososo 歌单 ${playlistId} 业务失败: result=${resp.result} errMsg=${resp.errMsg}`)
      return null
    }
    const data = resp?.data
    if (!data || typeof data !== 'object') return null

    // 元数据直接平铺在 data 上（不是 data.dirinfo）
    const dissname: string = data.dissname ?? data.title ?? data.name ?? 'QQ 歌单'
    const desc: string = data.desc ?? ''
    const logo: string = data.logo ?? data.headurl ?? ''
    const songlist: any[] = Array.isArray(data.songlist) ? data.songlist : []

    // 性能优化：不在此处并发拉 22 首 album 信息，让 _loadSong 阶段按需拉
    const mappedSongs: Song[] = songlist
      .filter((s: any) => s && (s.songmid || s.mid)) // 必须有 songmid（用于 URL/歌词）
      .map((s: any) => mapQQSongJsososo(s))

    return applyMetaOverrides({
      id: String(playlistId),
      name: dissname,
      cover: logo,
      desc,
      songs: mappedSongs,
    }, meta)
  }
  catch (e) {
    console.warn(`[useMusicSource] jsososo 歌单 ${playlistId} 拉取失败:`, e)
    return null
  }
}

/** jsososo songlist[].song → 本地 Song */
function mapQQSongJsososo(s: any): Song {
  // 关键：jsososo 用 songmid（不是 mid）；有些接口返回 mid 兼容
  const songmid = s.songmid ?? s.mid ?? ''
  const albumMid = s.albummid ?? s.album?.mid ?? ''
  return {
    id: makeApiSongId('qq', songmid),
    title: s.songname ?? s.name ?? s.title ?? '',
    artist: Array.isArray(s.singer)
      ? s.singer.map((x: any) => x.name ?? x).filter(Boolean).join(' / ')
      : (typeof s.singer === 'string' ? s.singer : ''),
    album: s.albumname ?? s.album?.name ?? '',
    // 封面：初始用 album.mid 拼模板（无需额外 API 请求即可显示）
    cover: albumMid ? buildQQAlbumCoverUrl(albumMid, '300') : '',
    duration: s.interval ?? s.duration ?? 0,
    url: '', // 懒加载：_loadSong 时由 resolveSongUrl 填充
    lrc: '', // 懒加载：_loadSong 时由 fetchLyric 填充
  }
}

/** jsososo /song?songmid=... → 真实封面 URL（拿不到时兑底 album 模板）
 *  实际响应：{ result: 100, data: { info, extras, track_info: { album: { mid }, ... } } }
 */
async function resolveQQCoverJsososo(baseUrl: string, songmid: string, fallbackAlbumMid?: string): Promise<string> {
  try {
    const url = `${baseUrl.replace(/\/$/, '')}/song?songmid=${encodeURIComponent(songmid)}`
    const resp = await $fetch<any>(url)
    if (resp?.result === undefined || resp.result !== 100) {
      return fallbackAlbumMid ? buildQQAlbumCoverUrl(fallbackAlbumMid, '300') : ''
    }
    const albumMid = resp?.data?.track_info?.album?.mid
    if (albumMid) return buildQQAlbumCoverUrl(albumMid, '300')
    return fallbackAlbumMid ? buildQQAlbumCoverUrl(fallbackAlbumMid, '300') : ''
  }
  catch {
    return fallbackAlbumMid ? buildQQAlbumCoverUrl(fallbackAlbumMid, '300') : ''
  }
}

/** jsososo /song/urls?id=...（批量）→ 真实 url
 *  ⚠️ jsososo 后端 /song/urls 需要 vip cookie 才能拿到 URL。
 *     本项目当前后端未配可用 cookie，因此**走解灰代理 useMusicUnblock**：
 *     - 真实代理接入后由 useMusicUnblock.fetchUnblockUrl 返回 { ok:true, url }
 *     - mock 阶段返回 { ok:false, reason:'mock' }，UI 应拦截播放并显示提示
 *
 *  保留 fallback：若解灰代理也失败，仍尝试直调 jsososo（也许部分歌不需要 cookie）。
 *  最终返回字符串：成功 = url，失败 = ''
 */
async function resolveQQUrlJsososo(baseUrl: string, songmid: string, quality: QQQuality): Promise<string> {
  // 1. 优先走解灰代理
  const songIdForUnblock = makeApiSongId('qq', songmid)
  const unblock = await fetchUnblockUrl(songIdForUnblock, quality)
  if (unblock.ok && unblock.url) {
    return unblock.url
  }

  // 2. 兑底：直调 jsososo（可能部分歌能拿到）
  try {
    const url = `${baseUrl.replace(/\/$/, '')}/song/urls?id=${encodeURIComponent(songmid)}`
    const resp = await $fetch<any>(url)
    if (resp?.result !== undefined && resp.result !== 100) {
      console.warn(`[useMusicSource] jsososo 歌曲 ${songmid} URL 业务失败: result=${resp.result} errMsg=${resp.errMsg}`)
      return ''
    }
    const map = resp?.data
    if (map && typeof map === 'object' && !Array.isArray(map)) {
      return map[songmid] ?? map[Object.keys(map)[0]] ?? ''
    }
    if (Array.isArray(map) && map.length > 0) {
      const item = map.find((x: any) => x.mid === songmid || x.songmid === songmid) ?? map[0]
      return item?.url ?? ''
    }
    return ''
  }
  catch (e) {
    console.warn(`[useMusicSource] jsososo 歌曲 ${songmid} url 获取异常:`, e)
    return ''
  }
}

/** jsososo /lyric?songmid=... → LRC 文本
 *  实际响应：{ result: 100, data: { lyric, trans, retcode, code, subcode } }
 *  README 说 lyric/trans 是 base64；实测当前后端已解码，无需 base64 decode。
 */
async function fetchQQLyricJsososo(
  baseUrl: string,
  songmid: string,
  options: { trans?: boolean },
): Promise<string> {
  try {
    const url = `${baseUrl.replace(/\/$/, '')}/lyric?songmid=${encodeURIComponent(songmid)}`
    const resp = await $fetch<any>(url)
    if (resp?.result !== undefined && resp.result !== 100) {
      console.warn(`[useMusicSource] jsososo 歌曲 ${songmid} 歌词失败: result=${resp.result}`)
      return ''
    }
    const data = resp?.data
    if (!data) return ''
    let result = data.lyric ?? ''
    if (options.trans && data.trans) result += '\n' + data.trans
    return result
  }
  catch (e) {
    console.warn(`[useMusicSource] jsososo 歌曲 ${songmid} 歌词异常:`, e)
    return ''
  }
}

// ============================================================================
// API 工厂
// ============================================================================

/**
 * 根据 api 配置构造 MusicDataSource
 */
function buildApiDataSource(apiCfg: MusicApiConfigNested | undefined): MusicDataSource {
  if (!apiCfg) {
    return {
      async fetchPlaylists() { return silentEmpty('api 配置为空', Playlist as never) },
      async resolveSongUrl() { return '' },
      async fetchLyric() { return '' },
    }
  }

  if (apiCfg.provider === 'netease') {
    // app.config.ts 中按 provider 把子配置嵌套在 netease/qq 子键下
    const cfg: NeteaseApiConfig = {
      provider: 'netease',
      baseUrl: apiCfg.netease?.baseUrl ?? '',
      cookie: apiCfg.netease?.cookie || undefined,
      level: apiCfg.netease?.level,
      playlistIds: apiCfg.netease?.playlistIds,
      playlists: apiCfg.netease?.playlists,
      unblock: apiCfg.netease?.unblock,
    }
    const baseUrl = cfg.baseUrl
    const cookie = cfg.cookie
    const level = cfg.level ?? DEFAULT_NETEASE_LEVEL
    // 优先使用 playlists（带元数据），回退到 playlistIds（简单 ID 列表）
    const metaList: PlaylistConfig[] = (() => {
      if (cfg.playlists && cfg.playlists.length > 0) return cfg.playlists
      if (cfg.playlistIds && cfg.playlistIds.length > 0) {
        return cfg.playlistIds.map(id => ({ id }))
      }
      return []
    })()

    return {
      async fetchPlaylists(): Promise<Playlist[]> {
        if (!baseUrl) return silentEmpty('网易云 baseUrl 未配置', Playlist as never)
        if (metaList.length === 0) {
          console.warn('[useMusicSource] 网易云未配置 playlists/playlistIds，返回空歌单')
          return []
        }
        const results = await Promise.all(
          metaList.map(meta => fetchNeteasePlaylist(baseUrl, String(meta.id), cookie, meta)),
        )
        // 过滤掉 disabled=true 和 null 的项
        return results.filter((p, i): p is Playlist => {
          if (p === null) return false
          if (metaList[i].disabled) return false
          return true
        })
      },
      async resolveSongUrl(songId: string): Promise<string> {
        if (!baseUrl) return ''
        const ref = parseApiRef(songId)
        if (!ref || ref.provider !== 'netease') return ''
        return resolveNeteaseUrl(baseUrl, ref.externalId, level, cookie)
      },
      async fetchLyric(songId: string): Promise<string> {
        if (!baseUrl) return ''
        const ref = parseApiRef(songId)
        if (!ref || ref.provider !== 'netease') return ''
        return fetchNeteaseLyric(baseUrl, ref.externalId, cookie)
      },
      async resolveCover(songId: string): Promise<string> {
        // 网易云 cover 已在 song.cover 中填了真实图片 URL（picUrl?param=300y300），
        // 调用方应直接使用 song.cover。这里返回空表示“无需额外处理”。
        return ''
      },
    }
  }

  if (apiCfg.provider === 'qq') {
    const cfg: QQApiConfig = {
      provider: 'qq',
      baseUrl: apiCfg.qq?.baseUrl || undefined,
      quality: apiCfg.qq?.quality,
      playlistIds: apiCfg.qq?.playlistIds,
      playlists: apiCfg.qq?.playlists,
      fetchQrc: apiCfg.qq?.fetchQrc,
      fetchTrans: apiCfg.qq?.fetchTrans,
      fetchRoma: apiCfg.qq?.fetchRoma,
    }
    const qqType = cfg.type ?? 'jsososo'
    const baseUrl = cfg.baseUrl || DEFAULT_QQ_BASE_JSOSOSO
    const quality = cfg.quality ?? DEFAULT_QQ_QUALITY
    // 优先使用 playlists（带元数据），回退到 playlistIds（简单 ID 列表）
    const metaList: PlaylistConfig[] = (() => {
      if (cfg.playlists && cfg.playlists.length > 0) return cfg.playlists
      if (cfg.playlistIds && cfg.playlistIds.length > 0) {
        return cfg.playlistIds.map(id => ({ id }))
      }
      return []
    })()

    // 仅支持 jsososo 后端（ygking/sansenjian 已完全删除）
    const fetchPlaylist = fetchQQPlaylistJsososo
    // jsososo 走解灰代理拿 URL（quality 透传）
    const resolveUrl = resolveQQUrlJsososo
    const fetchLyric = fetchQQLyricJsososo
    // jsososo 封面：从 /song?songmid 拿 album.mid 拼模板
    const resolveCover = resolveQQCoverJsososo

    return {
      async fetchPlaylists(): Promise<Playlist[]> {
        if (metaList.length === 0) {
          console.warn('[useMusicSource] QQ 未配置 playlists/playlistIds，返回空歌单')
          return []
        }
        const results = await Promise.all(
          metaList.map(meta => fetchPlaylist(baseUrl, meta.id, meta)),
        )
        return results.filter((p, i): p is Playlist => {
          if (p === null) return false
          if (metaList[i].disabled) return false
          return true
        })
      },
      async resolveSongUrl(songId: string): Promise<string> {
        const ref = parseApiRef(songId)
        if (!ref || ref.provider !== 'qq') return ''
        return resolveUrl(baseUrl, ref.externalId, quality)
      },
      async fetchLyric(songId: string): Promise<string> {
        const ref = parseApiRef(songId)
        if (!ref || ref.provider !== 'qq') return ''
        return fetchLyric(baseUrl, ref.externalId, {
          qrc: cfg.fetchQrc ?? false,
          trans: cfg.fetchTrans ?? false,
          roma: cfg.fetchRoma ?? false,
        })
      },
      async resolveCover(songId: string): Promise<string> {
        const ref = parseApiRef(songId)
        if (!ref || ref.provider !== 'qq') return ''
        return resolveCover(baseUrl, ref.externalId)
      },
    }
  }

  // spotify 暂未实装
  return {
    async fetchPlaylists() { return silentEmpty('spotify 暂未实装', Playlist as never) },
    async resolveSongUrl() { return '' },
    async fetchLyric() { return '' },
  }
}

// ============================================================================
// 配置解析
// ============================================================================

/**
 * 解析配置，决定要拉哪些源、合并顺序
 */
function resolveSourceFlags(): {
  pullLocal: boolean
  pullApi: boolean
  order: 'local-first' | 'api-first'
} {
  const config = useAppConfig()
  const music = (config.music ?? {}) as {
    source?: 'local' | 'api' | 'hybrid'
    enableLocal?: boolean
    enableApi?: boolean
    mergeOrder?: 'local-first' | 'api-first'
  }
  const mode = music.source ?? 'local'

  if (mode === 'local') return { pullLocal: true, pullApi: false, order: 'local-first' }
  if (mode === 'api') return { pullLocal: false, pullApi: true, order: 'api-first' }

  const pullLocal = music.enableLocal !== false
  const pullApi = music.enableApi !== false
  const order = music.mergeOrder ?? 'local-first'
  return { pullLocal, pullApi, order }
}

/** 安全拉取单个源，失败时返回空数组 */
async function safeFetch(source: MusicDataSource, label: string): Promise<Playlist[]> {
  try {
    const list = await source.fetchPlaylists()
    return Array.isArray(list) ? list : []
  }
  catch (e) {
    console.warn(`[useMusicSource] ${label} 数据源拉取失败:`, e)
    return []
  }
}

/**
 * 合并两个歌单列表并去重（按 id）
 */
function mergePlaylists(a: Playlist[], b: Playlist[]): Playlist[] {
  const seen = new Set<string>()
  const out: Playlist[] = []
  for (const pl of [...a, ...b]) {
    if (!seen.has(pl.id)) {
      seen.add(pl.id)
      out.push(pl)
    }
  }
  return out
}

// ============================================================================
// 混合数据源
// ============================================================================

const hybridSource: MusicDataSource = (() => {
  // api 子源（每次调用时构造，读取最新 config）
  function apiSubSource(): MusicDataSource {
    const config = useAppConfig()
    return buildApiDataSource(config.music?.api as MusicApiConfigNested | undefined)
  }

  return {
    async fetchPlaylists(): Promise<Playlist[]> {
      const { pullLocal, pullApi, order } = resolveSourceFlags()
      if (!pullLocal && !pullApi) {
        console.warn('[useMusicSource] hybrid 模式下 enableLocal 和 enableApi 都为 false，返回空歌单')
        return []
      }
      if (pullLocal && !pullApi) return localPlaylists
      if (pullApi && !pullLocal) {
        return safeFetch(apiSubSource(), 'api').then(list => list.map(p => prefixPlaylistId('api', p)))
      }
      const [rawLocal, rawApi] = await Promise.all([
        safeFetch(localSource, 'local'),
        safeFetch(apiSubSource(), 'api'),
      ])
      const taggedLocal = rawLocal.map(p => prefixPlaylistId('local', p))
      const taggedApi = rawApi.map(p => prefixPlaylistId('api', p))
      return order === 'api-first'
        ? mergePlaylists(taggedApi, taggedLocal)
        : mergePlaylists(taggedLocal, taggedApi)
    },
    async resolveSongUrl(songId: string): Promise<string> {
      if (songId.startsWith('local:')) return localSource.resolveSongUrl(songId)
      if (songId.startsWith('api:')) return apiSubSource().resolveSongUrl(songId)
      const config = useAppConfig()
      const mode = (config.music?.source ?? 'local') as string
      return mode === 'api' ? apiSubSource().resolveSongUrl(songId) : localSource.resolveSongUrl(songId)
    },
    async fetchLyric(songId: string): Promise<string> {
      if (songId.startsWith('local:')) return localSource.fetchLyric(songId)
      if (songId.startsWith('api:')) return apiSubSource().fetchLyric(songId)
      return ''
    },
    async resolveCover(songId: string): Promise<string> {
      if (songId.startsWith('local:')) return localSource.resolveCover(songId)
      if (songId.startsWith('api:')) return apiSubSource().resolveCover(songId)
      return ''
    },
  }
})()

// ============================================================================
// 公共工厂
// ============================================================================

/**
 * 按需补齐某歌单指定索引范围内歌曲的真实封面 URL。
 * 性能优化：fetchPlaylists 阶段所有歌曲 cover 都用 playlistCover 兑底，
 * 调用方在用户进入 songs 视图 / 滚动列表时调本函数补齐
 * （建议首批 8 首 + 滚动到底追加下一批）。
 *
 * 注：jsososo 的 fetchPlaylists 已在阶段用 album.mid 拼好模板 URL（无需补齐），
 *     因此 enrichSongCovers 在 jsososo 下是个空操作（保留兼容）。
 *
 * @param playlist 歌单对象（会被原地修改 songs[].cover）
 * @param indexes  要补齐的歌曲索引数组
 * @param cfg     可选并发限制，默认 4
 */
export async function enrichSongCovers(
  playlist: Playlist,
  indexes: number[],
  cfg: { concurrency?: number } = {},
): Promise<void> {
  if (!playlist.songs.length || !indexes.length) return
  const concurrency = Math.max(1, cfg.concurrency ?? 4)
  const config = useAppConfig()
  const apiCfg = config.music?.api as MusicApiConfigNested | undefined
  if (!apiCfg?.qq?.baseUrl) return
  const baseUrl = apiCfg.qq.baseUrl

  // 仅处理 api 歌单
  if (!playlist.id.startsWith('api:')) return

  // jsososo：歌曲封面已用 album.mid 在 fetchPlaylists 阶段拼好，无需补齐
  // （enrichSongCovers 是为旧 ygking/sansenjian 设计的兼容层；jsososo 下是空操作）
  return

  const queue = [...new Set(indexes.filter((i) => i >= 0 && i < playlist.songs.length))]
  const inFlight: Promise<void>[] = []

  async function worker(): Promise<void> {
    while (queue.length) {
      const i = queue.shift()
      if (i === undefined) return
      const song = playlist.songs[i]
      const ref = parseApiRef(song.id)
      if (!ref) continue
      try {
        const url = await resolveCover(baseUrl, ref.externalId)
        if (url) {
          song.cover = url
        }
      }
      catch {
        // 兑底保持 playlistCover，不报错
      }
    }
  }

  for (let i = 0; i < Math.min(concurrency, queue.length); i++) {
    inFlight.push(worker())
  }
  await Promise.all(inFlight)
}

/** 根据配置获取数据源 */
export function useMusicSource(): MusicDataSource {
  const config = useAppConfig()
  const sourceType = config.music?.source ?? 'local'

  if (sourceType === 'api') {
    const apiCfg = config.music?.api as MusicApiConfigNested | undefined
    const base = buildApiDataSource(apiCfg)
    return {
      async fetchPlaylists() {
        const list = await safeFetch(base, 'api')
        return list.map(p => prefixPlaylistId('api', p))
      },
      async resolveSongUrl(songId: string) {
        if (songId.startsWith('local:')) return localSource.resolveSongUrl(songId)
        return base.resolveSongUrl(songId)
      },
      async fetchLyric(songId: string) {
        if (songId.startsWith('local:')) return localSource.fetchLyric(songId)
        return base.fetchLyric(songId)
      },
      async resolveCover(songId: string) {
        if (songId.startsWith('local:')) return localSource.resolveCover(songId)
        return base.resolveCover(songId)
      },
    }
  }
  if (sourceType === 'hybrid') return hybridSource
  return localSource
}

/** 便捷方法：获取所有歌单 */
export async function fetchAllPlaylists(): Promise<Playlist[]> {
  const source = useMusicSource()
  return source.fetchPlaylists()
}