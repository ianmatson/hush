export const SETTINGS_SAMPLE = `{
  "views": [{
    "id": "website", "name": "Website",
    "searches": ["label:website is:open"],
    "groupBy": "status"
  }],
  "categoryGroups": [{
    "id": "area", "name": "Area",
    "categories": [{
      "id": "deps", "name": "Dependencies",
      "rule": "author:dependabot*",
      "description": "", "color": "teal"
    }]
  }],
  "keys": { "dash.snooze": ["z"] },
  "swipe": { "dash": { "right": "snooze" } },
  "pushDigestMinutes": 30
}`;
