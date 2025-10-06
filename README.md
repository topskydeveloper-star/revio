# Outlook and PSA Sync Integration

 This Integration syncs non private event in both directions of psa calendar and Outlook/MsTeams Calendar.
 Built on Schedulers, where each run of scheduler sync data in one direction, ie one flow to sync data from Outlook to PSA other flow syncs from PSA outlook.
 System process the *sliding window* of events from PSA and syncs it with Outlook, whearas Outlook process on individual events, each individual updates (add, update, delete) at oulook triggers notifications to our integration, all notifications are stored in queue to be processed at scheduled run of outtlook to psa flow.

 *Sliding Window* is organization configured time period where the integrations should look for syncing. this is configured via [configuration variable](https://github.com/Rev-io/integrations-prismatic/blob/dev/README.md#1configuration-variables) start date and end date.
 
## Table Of Content
   
   1.  Configuration Variables
   2.  User Configuration Variables and Connections
   3.  Troubleshooting
   4.  FLows


## 1. Configuration Variables

-**PSA Config X-RevIo-Host**  Organization specific value, supplied to internal api to issue JWT
- **PSA JWT URL** Rev.io Url to issue Jwt
- **PSA Endpoint URL** Rev.io api clusturs base url, this provides common endpoints toa ccess psa app programmaticaly.
- **PSA Calendar Search Date In Past**
- **PSA Calender Search Date In Future**
  These two Past and Future days number should in postive value, (negative value creates a disoriented window either excluding presnt date).
  the start date and end date creates the sliding window.Ie 90 in both creates a range of 90 days in past to 90 days in future.
- **Check PSA Calendar Schedule** sets the cron expression for the time PSA sync will run
- **Check Outlook Calendat Schedule** sets the cron outlook sync will run

  ```diff
  -CAUTION:donot overlap both schedule, it will create race around condition with cross flow state, where both flow writing data to cross flow but overwritten with the data from last ending flow.
  ```


## 2. User Configuration Variables and Connections

These are coneections, where individual user will connect with their own sso of outlook and PSA to provide permissions.
OrgDeployers can see the configurations value, but are not editable, it contains the scopes, urls needed by PSA web app and Outlook touse this integrations.

each users had to enable this for themself while enabling it via marketplace.

## 3. Troubleshooting

  #### Ques 1: Integrations are running for very long time
  
  This could be because of volume of events integration is processing, Reduce the sliding window in [configurations variablles]() to more shorter period.
  if the start and end date is 90 days, the sliding window is of 180 days, ie 6 months of event are tracked by integration, reduce the start date to 1 days(or 0) in past, 
  if you dont want integration to work on any changes done to any events that is already in past, saving bandwith and processing speed of integration.
  Larger end date is only recommended if bussiness wnat to quickly update the event that are months away, if it is fine to get outlook update only just before a month of event, set end to 1 month/30days.

```diff
!Lesser the time period, the integration is processing on less work items.
```
  
  #### Ques 2: Some Outlook Events are not synced
This could be because of concurrent race around condition with  update event on cross flow state. If PSA Flow is running and at the same time new outlook event is notified , althought the flow will write to queue and end, but the flow ending last will update the cross flow state . Cross flow state is not database and certainly not ACID.

  ```diff
!Concurrent flow runs create race around conditions
```
  #### Ques 3 : None of the Outlook event is syncing
  Check if Outlook Lifecycle and Outlook Notifcation handshake flows are getting triggered frequently (within max 1 hour)

## 4. Prismatic flows.


  #### Notification Flow
    
  1. Notification FLow

This Flow on subscription creation, creates a handshake with outlook and on subsequent event updates process outlook notification to cross flow stae's queue.


  2. Lifecycle Notifcation FLow

This flow on subscription creation, does a handshake with outlook and also handles the refresh of token reminders.
     
  3. Refresh Token FLow

This flow on refresh reminders from outlokk, update the token to outlook, max lifecycle of token can only be 1 hour.
    
  #### Scheduler Sync Flow

  1. Outlook to Psa Sync

Flow that is triggered via scheduler(see user config outlook scheduler settings) to process all the stored notifications from outlook since the last run, at the ned of   flow update user's cross flow state with synced events and clears all pending notifactions as processed.
     
  2. PSA to Outlook Sync

Flow that is triggered via scheduler(see user config PSA scheduler settings) , it pulls all the events in sliding window at PSA, compares the available record with the state of event that is stored in cross flow state, if change is detected it push changes to outlook . At the end of flow update the cross flow state with the updated state for changed events.

    
  #### Admin Flows

  1. Check Cross Flow State

  Prints the user cross flow data currently stores, essential for debugging stored events that are mapped, pending notifcations, user configs and other config values.
     
  2. Clear Cross FLow State
 This flow clears all synced mapping of the PSA-Outlook events, also cleans up Outlook Notifications configurations and all other user data


  ```diff
- CAUTION : DONOT use this flow if you are not sure what you are doing.
This removes all the tracked mapping between PSA and outlook events,
next flow run will create all new outlook event for items present in PSA during configured sliding window dates.
    
    

 
