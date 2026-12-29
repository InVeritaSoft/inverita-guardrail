/**
 * Capitalized words that are not part of a person's name.
 *
 * Used only by the bare name-and-date check of `dob_name_proximity`: in
 * "2021-03-04 Merge Branch" the pair is not a person. A pair counts as a name
 * unless one of its words is listed, so an unknown word blocks (the safe side).
 *
 * Before adding a word, check that it is not also a common first name or
 * surname: listing "Page", "Grant", "Jan", "Day", "West" or "Field" would let real
 * people through. This list never affects a date with a birth label or
 * patient wording nearby.
 */
export const NON_NAME_WORDS = new Set(
  `
  a and are as at but by for from if in into is it its no not of on or our out over
  since than that the their then there these they this those until up was we were
  when where which while who why with you your after before all also any both each every

  monday tuesday wednesday thursday friday saturday sunday january february march
  july september october november december feb mar apr jul aug sep sept oct nov dec
  today yesterday tomorrow daily weekly monthly quarterly yearly annual date dates
  days week month year time timestamp next last previous current due new old

  accept accepted access account accounts action actions active add added additional admin
  alert alerts api app apps application apply approve approved archive assigned async attach
  audit auth authentication automated automation azure backend backlog backup badge banner
  bar beta blocked board body branch browser bug bugs build builds button buttons
  cache calendar cancel cancelled canceled category certificate change changed changelog
  changes chart chat check checked checklist checkout choose chrome clear click clicked
  clicking client clone close closed cloud cluster code column columns comment comments
  commit commits complete completed component components config configuration confirm
  confirmed confluence connect connected connection console container content controller
  copy coverage create created credentials critical cutover dashboard data database datadog
  debug default delete deleted demo dependency deploy deployed deployment deployments
  deprecated description design desktop details dev developer development device dialog
  disable disabled docker docs document documentation done door download draft drawer
  dropdown duplicate edit edited email enable enabled end endpoint engine entity entry
  environment epic error errors event events exception existing expired expires export
  exported failed failure feature features file files filter final finding
  findings finish finished first fix fixed flow folder follow footer form format found
  framework frontend front full function gateway general generated git github gitlab google
  grid group guide handler header health history home host hotfix hub icon image import
  imported improved incident info initial input install installed instance integration
  internal invalid invoice issue issues item items jira job jobs known label labels latest
  layout library link links list lists live load loaded loading local log logged login
  logout logs main maintenance manager manual menu merge merged message messages
  method microsoft migration migrations milestone minor missing mobile modal model module
  modules moved navigation network node note notes notice notification notifications null
  number object office open opened order orders other output overview owner package panel
  parser patch path payment pending performance permission permissions phase pipeline plan
  planned platform plugin policy popup portal preview primary private process processed
  processing prod product production profile progress project projects prompt property
  provider public publish published pull push query queue ready recent record records
  refactor refactored refill refresh regression release released releases reload remove
  removed rename renamed renew report reports repository request requests required reset
  resolved resource response restart result results retry retrospective review reviewed
  role roles rollback rollout route row rows rule rules run runbook running runtime sandbox
  save saved scan schedule scheduled schema scope screen script search secret
  section security select selected semantic send sent server servers service services
  session set settings setup shared show sidebar signed smoke software solution source
  sprint staging standup start started state static status step steps storage studio
  style submit subscription success summary support sync system tab table tag task tasks
  team template test tested testing tests text third ticket tickets title toast token tool
  tools total tracking type types unit update updated updates upgrade upgraded upload
  uploaded url usage user users valid validation value values verified version versioning
  versions view visual warning web webhook website widget window windows work workflow
  workspace

  east eastern northern south southern western central pacific
  zealand united states kingdom america american europe european
  `
    .split(/\s+/)
    .filter(Boolean),
);
