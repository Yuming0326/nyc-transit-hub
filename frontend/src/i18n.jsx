import React, { createContext, useContext, useMemo, useState } from 'react';

const dictionaries = {
  en: {
    appName: 'NYC Transit Hub', tagline: 'Plan with live and scheduled transit information.',
    dashboard: 'Stations', explore: 'Lines & map', planner: 'Trip planner', services: 'Service info', notifications: 'Notifications',
    language: 'Language', english: 'English', chinese: '简体中文', signIn: 'Sign in with Google', signOut: 'Sign out', checkingSignIn: 'Checking sign-in…',
    liveMode: 'Live mode', demoMode: 'Demo mode', modeUnavailable: 'Backend mode unavailable', checkingBackend: 'Checking backend…',
    retry: 'Retry', loading: 'Loading…', unavailable: 'Unavailable', unknown: 'Unknown', updated: 'Updated', source: 'Source',
    originalMta: 'MTA notices are shown in their original language.',
    exploreTransit: 'Explore transit', subway: 'Subway', bus: 'Bus', searchRoutes: 'Search routes', searchRoutesHint: 'Route name or label', noRoutes: 'No routes match your search.', stopsStations: 'Stops & stations', noStops: 'No stations or stops are listed for this route.', interactiveMap: 'Interactive map', refreshMap: 'Refresh map',
    planJourney: 'Plan a journey', origin: 'Origin', destination: 'Destination', departure: 'Departure date and time', findJourneys: 'Find journeys', journeyOptions: 'Journey options',
    serviceStatus: 'Service status', refresh: 'Refresh', equipment: 'Elevators & escalators', coverage: 'Coverage',
    subscriptions: 'Subscriptions', selectedStation: 'Selected station', enableAlerts: 'Enable station alerts', disableAlerts: 'Disable station alerts', signInNotifications: 'Sign in to manage subscriptions and view private notifications.', noNotifications: 'No notifications yet.',
    openLineInExplore: 'Open this line in Lines & map', openOnDashboard: 'Open in Stations', close: 'Close',
    savedStations: 'Saved stations', accountsUnavailable: 'Firebase configuration is required for accounts.', signInToSaveStations: 'Sign in to save stations.', retrySavedStations: 'Retry saved stations', noSavedStations: 'No saved stations yet. Tap ☆ next to a station name to save it.', saveStation: 'Save station', removeSavedStation: 'Remove saved station', nearby: 'Nearby', useMyLocation: 'Use my location', locating: 'Finding your location…', locationDenied: 'Location access is off. Search for a station instead.', locationUnavailable: 'Your location is unavailable. Search for a station instead.', minWalk: 'min walk', findStation: 'Find a station', searchStationsPlaceholder: 'Search stations or lines', searchResults: 'Search results', noStationsMatch: 'No stations match your search.', fullTimetable: 'Full timetable', timetableNote: 'Scheduled times for later or other days',
    goodService: 'Good service', disruption: 'Disruption', allGoodService: 'Good service on all lines', lineDisrupted: 'line with disruptions', linesDisrupted: 'lines with disruptions', noStationSelected: 'No station selected', unknownNotAccessible: 'Unknown does not mean accessible.', pickStationFirst: 'Pick a station on the Stations tab first.', noEquipment: 'The source reports no equipment at this station.', noEquipmentRecords: 'No equipment records are available; accessibility is unknown.', elevator: 'Elevator', escalator: 'Escalator', estimatedReturn: 'Estimated return', noStatusRecords: 'No route status records are available.', basis: 'Basis', notSupplied: 'not supplied', pickStationToSubscribe: 'Pick a station on the Stations tab to subscribe to its alerts.', alertsOn: 'Alerts on', alertsOff: 'Alerts off', subscriptionNote: 'Turn on alerts for the station you picked on the Stations tab. Subscriptions are separate from saved stations. New notices are checked every 30 seconds while this page is open.', unreadLabel: 'Unread', markRead: 'Mark read', markUnread: 'Mark unread',
    stationStatus: 'Station status', disruptionReported: 'Disruption reported', seeAlertsAbove: 'Open the service alerts at the top for details.', noReportedIssues: 'No reported issues', lineStatusUnavailable: 'Line status unavailable right now', outageOne: 'out of service', outageMany: 'out of service', allWorking: 'All working', noEquipmentData: 'No data', working: 'working', outOfService: 'out of service',
    subscriptionHint: 'Get a notice in the 🔔 menu when this station has a disruption.', noNotificationsHint: 'No notices yet. Turn on 🔔 alerts for a station to get one when its service is disrupted.',
    equipmentOut: 'elevator/escalator out', show: 'Show',
    signInShort: 'Sign in',
    stop: 'stop', boardAt: 'Board at', exitAt: 'Exit at', scheduleLoaded: 'schedule data loaded', getOffAt: 'Get off at', busPlanSlow: 'Trips with buses can take up to 2 minutes the first time, while bus timetables load on the server. Later searches are fast.', getOnAt: 'Get on at', inStation: 'inside the station', walk: 'walk', toward: 'Toward', or: 'or', transferTo: 'then transfer to', thenWalkTo: 'then walk to', elevatorUnit: 'elevator', elevatorUnits: 'elevators', escalatorUnit: 'escalator', escalatorUnits: 'escalators',
    save: 'Save', saved: 'Saved', removeSaved: 'Remove saved item', updating: 'Updating…', savedRoutesStops: 'Saved routes & stops', signInToSave: 'Sign in to save bus stops and routes.', noSavedRoutesStops: 'Nothing saved yet. Pick a route or bus stop below and press Save.', noLongerListed: 'No longer in the catalog', busStop: 'Bus stop', busRoute: 'Bus route', subwayRoute: 'Subway route', subwayStation: 'Subway station', transitMode: 'Transit mode', chooseBusRoute: 'Choose a bus route to show it on the map.', noArrivals: 'No upcoming live arrivals were reported.',
    searching: 'Searching…', searchStationsHint: 'Search subway stations', busRouteHint: 'Search bus routes, e.g. M15', busStopHint: 'Filter stops on this route', changeRoute: 'Choose a different route', clear: 'Clear', swap: 'Swap', useModes: 'Travel by', planning: 'Planning…', plannerNote: 'Schedule-based subway and bus journeys. Live delays and rerouting are not included.', selectBoth: 'Select both an origin and a destination.', invalidDeparture: 'Enter a valid departure date and time.', timedOut: 'The request timed out. Please retry.', noServiceInWindow: 'No scheduled service connects these places in the next 24 hours.', noJourney: 'No journey was found in the supported time window.', plannerEmpty: 'Choose an origin, a destination and a departure time.', option: 'Option', transfer: 'transfer', transfers: 'transfers', sameStop: 'Origin and destination are the same place.', walkTo: 'Walk to', takeBus: 'Take bus', takeSubway: 'Take the', stops: 'stops', scheduleBasis: 'Times come from published schedules',
  },
  zh: {
    appName: '纽约交通中心', tagline: '结合实时与计划时刻信息规划出行。',
    dashboard: '车站', explore: '线路与地图', planner: '行程规划', services: '服务信息', notifications: '通知',
    language: '语言', english: 'English', chinese: '简体中文', signIn: '使用 Google 登录', signOut: '退出登录', checkingSignIn: '正在检查登录状态…',
    liveMode: '实时模式', demoMode: '演示模式', modeUnavailable: '无法确认后端模式', checkingBackend: '正在检查后端…',
    retry: '重试', loading: '加载中…', unavailable: '不可用', unknown: '未知', updated: '更新时间', source: '来源',
    originalMta: 'MTA 公告保留其原始语言，不自动翻译。',
    exploreTransit: '探索公共交通', subway: '地铁', bus: '公交', searchRoutes: '搜索线路', searchRoutesHint: '线路名称或编号', noRoutes: '没有符合条件的线路。', stopsStations: '站点与车站', noStops: '这条线路暂无站点信息。', interactiveMap: '交互式地图', refreshMap: '刷新地图',
    planJourney: '规划行程', origin: '起点', destination: '终点', departure: '出发日期和时间', findJourneys: '查找行程', journeyOptions: '行程方案',
    serviceStatus: '服务状态', refresh: '刷新', equipment: '电梯与扶梯', coverage: '数据覆盖情况',
    subscriptions: '订阅', selectedStation: '当前车站', enableAlerts: '启用车站提醒', disableAlerts: '停用车站提醒', signInNotifications: '登录后可管理订阅并查看私人通知。', noNotifications: '暂无通知。',
    openLineInExplore: '在线路与地图中查看该线路', openOnDashboard: '在车站页打开', close: '关闭',
    savedStations: '收藏的车站', accountsUnavailable: '需要配置 Firebase 才能使用账户。', signInToSaveStations: '登录后即可收藏车站。', retrySavedStations: '重试收藏车站', noSavedStations: '还没有收藏车站。点击车站名称旁的 ☆ 即可收藏。', saveStation: '收藏车站', removeSavedStation: '取消收藏车站', nearby: '附近', useMyLocation: '使用我的位置', locating: '正在定位…', locationDenied: '位置权限已关闭，请直接搜索车站。', locationUnavailable: '无法获取位置，请直接搜索车站。', minWalk: '分钟步行', findStation: '查找车站', searchStationsPlaceholder: '搜索车站或线路', searchResults: '搜索结果', noStationsMatch: '没有符合条件的车站。', fullTimetable: '完整时刻表', timetableNote: '查看稍后或其他日期的计划时间',
    goodService: '运行正常', disruption: '服务中断', allGoodService: '所有线路运行正常', lineDisrupted: '条线路受影响', linesDisrupted: '条线路受影响', noStationSelected: '未选择车站', unknownNotAccessible: '“未知”不代表无障碍可用。', pickStationFirst: '请先在车站页中选择车站。', noEquipment: '数据源显示该站没有电梯或扶梯。', noEquipmentRecords: '暂无设备记录，无障碍情况未知。', elevator: '电梯', escalator: '扶梯', estimatedReturn: '预计恢复', noStatusRecords: '暂无线路状态记录。', basis: '依据', notSupplied: '未提供', pickStationToSubscribe: '请先在车站页中选择车站以订阅提醒。', alertsOn: '提醒已开启', alertsOff: '提醒已关闭', subscriptionNote: '为你在车站页中选择的车站开启提醒。订阅与收藏的车站相互独立。此页面打开时每 30 秒检查一次新通知。', unreadLabel: '未读', markRead: '标为已读', markUnread: '标为未读',
    stationStatus: '车站状态', disruptionReported: '有服务中断', seeAlertsAbove: '详情请展开顶部的服务提醒。', noReportedIssues: '暂无问题报告', lineStatusUnavailable: '暂时无法获取线路状态', outageOne: '台停用', outageMany: '台停用', allWorking: '全部正常', noEquipmentData: '暂无数据', working: '正常', outOfService: '停用',
    subscriptionHint: '该站出现服务中断时，在 🔔 菜单中收到通知。', noNotificationsHint: '暂无通知。为车站开启 🔔 提醒后，服务中断时会收到通知。',
    equipmentOut: '台电梯/扶梯停用', show: '展开',
    signInShort: '登录',
    stop: '站', boardAt: '上车站', exitAt: '下车站', scheduleLoaded: '时刻表数据导入于', getOffAt: '下车：', busPlanSlow: '包含公交的行程首次查询可能需要约 2 分钟（服务器正在加载公交时刻表），之后会很快。', getOnAt: '上车：', inStation: '（站内换乘）', walk: '步行', toward: '开往', or: '或', transferTo: '然后换乘', thenWalkTo: '然后步行至', elevatorUnit: '部电梯', elevatorUnits: '部电梯', escalatorUnit: '部扶梯', escalatorUnits: '部扶梯',
    save: '收藏', saved: '已收藏', removeSaved: '取消收藏', updating: '更新中…', savedRoutesStops: '收藏的线路与站点', signInToSave: '登录后可收藏公交站和线路。', noSavedRoutesStops: '还没有收藏。选择下方的线路或公交站并点击“收藏”。', noLongerListed: '已不在目录中', busStop: '公交站', busRoute: '公交线路', subwayRoute: '地铁线路', subwayStation: '地铁站', transitMode: '交通方式', chooseBusRoute: '请选择一条公交线路以在地图上显示。', noArrivals: '暂无实时到站信息。',
    searching: '搜索中…', searchStationsHint: '搜索地铁站', busRouteHint: '搜索公交线路，例如 M15', busStopHint: '筛选该线路的站点', changeRoute: '选择其他线路', clear: '清除', swap: '交换', useModes: '出行方式', planning: '规划中…', plannerNote: '基于时刻表的地铁和公交行程，不包含实时延误与改道。', selectBoth: '请选择起点和终点。', invalidDeparture: '请输入有效的出发时间。', timedOut: '请求超时，请重试。', noServiceInWindow: '未来 24 小时内没有连接这两地的计划班次。', noJourney: '在支持的时间范围内未找到行程。', plannerEmpty: '请选择起点、终点和出发时间。', option: '方案', transfer: '次换乘', transfers: '次换乘', sameStop: '起点与终点相同。', walkTo: '步行至', takeBus: '乘坐公交', takeSubway: '乘坐', stops: '站', scheduleBasis: '时间来自公布的时刻表',
  },
};

const I18nContext = createContext(null);

export function I18nProvider({ children }) {
  const [language, setLanguageState] = useState(() => localStorage.getItem('transit-language') || 'en');
  function setLanguage(value) {
    const next = value === 'zh' ? 'zh' : 'en';
    localStorage.setItem('transit-language', next);
    document.documentElement.lang = next === 'zh' ? 'zh-CN' : 'en';
    setLanguageState(next);
  }
  const value = useMemo(() => ({ language, setLanguage, t: key => dictionaries[language][key] || dictionaries.en[key] || key }), [language]);
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  return useContext(I18nContext);
}
