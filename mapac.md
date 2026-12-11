**code review/refactor**
review code at 91f5968a3bd70125a92996cb1d210a798dca13d2
base on map coord ne_lat_lng + sw_lat_lng + zoom to do search


changes for map comp

emit two event
zoomed with zoomlevel
moved with new coord  [center, ne, sw,]
resize should also has event [center,ne, sw] but not in this implmentation scope

when zoomed or moved, trigger url change with route, and redo search and refresh pins with new result
when click removeboundary trigger url change with route, and redo search and refresh pins with new result

new search
what's new search, when there is geo info, and geo info changed with new results new boundary.
Ideally every new search should abole to fetch a new boundary successfully
if there is new boundary data update and redner boundary for the new search, for some case missing boundary, we just leave it empty (remove prev search boundary anyway)
#1 geo info changed
#2 school area search


fitbound
only when it's new search do fitbound, and remove any boundary info.
fitbound priority
if there is boundary, boundary has higher priority
if no boundary, fitboundary by search results pins lat,ln.


boundary status toogle
build a button like
<button> icon-(lock/unlock) enable/disable</button>
the button only show when there is boundary on the map.

lock/unlock is status, by default is unlock, user could switch between lock/unlock.

if unlock
enable/disable label is base on center of map is in/out the boundary outline (boundary outline see temp.png redline as example)
I guess the code logic like get maxlat, minlat, maxlng, minlng from boundary polygon, then check maxlat>centerlat>minlat && maxlng> centerlng > minlat

if lock,
remmber current label about enable/disable, no matter how map center change, keep current status.

if enable
url is geolUrl/?coordString

if disable
url is search/?coordstring

coordstring always update when map moving

switch from enable to disable
record the last geoinfo in url (Ideally it should be geo for boundary), apply current coord string in url
switch from disable to enable
put last record geoinfo in url (Ideally it should be geo for boundary), keep current coord string in url

switch from lock to unlock,
  check if need update disable/enable by check mapcenter is in/out boundary outline instantly
switch from unlock to lock, nothing change need instantly


if map boundary is enable and no result, show a tip flyin and point to the button. tip is about "disable boundary and show result in current map"

click button logic
  when lock click will be unlock, check logic "switch from lock to unlock".
  when unlock enable click will be lock disable (spetial logic)
  when unlock disable click will be lock disable



