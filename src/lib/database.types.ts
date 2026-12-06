
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "app_users": {
                  Row: {
                    "active": boolean,"created_at": string,"is_admin": boolean,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"created_at"?: string,"is_admin"?: boolean,"user_id": string
                  }
                  Update: {
                    "active"?: boolean,"created_at"?: string,"is_admin"?: boolean,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"availability": {
                  Row: {
                    "match_id": string,"note": string | null,"person_id": string,"status": Database["public"]['Enums']["availability_status"],"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "match_id": string,"note"?: string | null,"person_id": string,"status": Database["public"]['Enums']["availability_status"],"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "match_id"?: string,"note"?: string | null,"person_id"?: string,"status"?: Database["public"]['Enums']["availability_status"],"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "availability_match_id_fkey"
      columns: ["match_id"]
isOneToOne: false
      referencedRelation: "match_results"
      referencedColumns: ["match_id"]
    },{
      foreignKeyName: "availability_match_id_fkey"
      columns: ["match_id"]
isOneToOne: false
      referencedRelation: "matches"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "availability_person_id_fkey"
      columns: ["person_id"]
isOneToOne: false
      referencedRelation: "people"
      referencedColumns: ["id"]
    }
                  ]
                },"invites": {
                  Row: {
                    "accepted_at": string | null,"created_at": string,"email": string,"id": string,"invited_by": string | null,"person_id": string | null,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "accepted_at"?: string | null,"created_at"?: string,"email": string,"id"?: string,"invited_by"?: string | null,"person_id"?: string | null,"user_id"?: string | null
                  }
                  Update: {
                    "accepted_at"?: string | null,"created_at"?: string,"email"?: string,"id"?: string,"invited_by"?: string | null,"person_id"?: string | null,"user_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "invites_person_id_fkey"
      columns: ["person_id"]
isOneToOne: false
      referencedRelation: "people"
      referencedColumns: ["id"]
    }
                  ]
                },"match_line_players": {
                  Row: {
                    "line_id": string,"person_id": string,"side": Database["public"]['Enums']["line_side"],"slot": number
                  }
                  ComputedFields: never
                  Insert: {
                    "line_id": string,"person_id": string,"side": Database["public"]['Enums']["line_side"],"slot": number
                  }
                  Update: {
                    "line_id"?: string,"person_id"?: string,"side"?: Database["public"]['Enums']["line_side"],"slot"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "match_line_players_line_id_fkey"
      columns: ["line_id"]
isOneToOne: false
      referencedRelation: "match_lines"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "match_line_players_person_id_fkey"
      columns: ["person_id"]
isOneToOne: false
      referencedRelation: "people"
      referencedColumns: ["id"]
    }
                  ]
                },"match_line_sets": {
                  Row: {
                    "is_match_tiebreak": boolean,"line_id": string,"set_number": number,"them_games": number,"them_tiebreak": number | null,"us_games": number,"us_tiebreak": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "is_match_tiebreak"?: boolean,"line_id": string,"set_number": number,"them_games": number,"them_tiebreak"?: number | null,"us_games": number,"us_tiebreak"?: number | null
                  }
                  Update: {
                    "is_match_tiebreak"?: boolean,"line_id"?: string,"set_number"?: number,"them_games"?: number,"them_tiebreak"?: number | null,"us_games"?: number,"us_tiebreak"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "match_line_sets_line_id_fkey"
      columns: ["line_id"]
isOneToOne: false
      referencedRelation: "match_lines"
      referencedColumns: ["id"]
    }
                  ]
                },"match_lines": {
                  Row: {
                    "id": string,"kind": Database["public"]['Enums']["line_kind"],"line_number": number,"match_id": string,"outcome": Database["public"]['Enums']["line_outcome"] | null,"updated_at": string,"winner": Database["public"]['Enums']["line_side"] | null
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: string,"kind": Database["public"]['Enums']["line_kind"],"line_number": number,"match_id": string,"outcome"?: Database["public"]['Enums']["line_outcome"] | null,"updated_at"?: string,"winner"?: Database["public"]['Enums']["line_side"] | null
                  }
                  Update: {
                    "id"?: string,"kind"?: Database["public"]['Enums']["line_kind"],"line_number"?: number,"match_id"?: string,"outcome"?: Database["public"]['Enums']["line_outcome"] | null,"updated_at"?: string,"winner"?: Database["public"]['Enums']["line_side"] | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "match_lines_match_id_fkey"
      columns: ["match_id"]
isOneToOne: false
      referencedRelation: "match_results"
      referencedColumns: ["match_id"]
    },{
      foreignKeyName: "match_lines_match_id_fkey"
      columns: ["match_id"]
isOneToOne: false
      referencedRelation: "matches"
      referencedColumns: ["id"]
    }
                  ]
                },"matches": {
                  Row: {
                    "created_at": string,"created_by": string | null,"id": string,"is_home": boolean | null,"opponent_team_id": string | null,"site": string | null,"starts_at": string,"status": Database["public"]['Enums']["match_status"],"team_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"is_home"?: boolean | null,"opponent_team_id"?: string | null,"site"?: string | null,"starts_at": string,"status"?: Database["public"]['Enums']["match_status"],"team_id": string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"is_home"?: boolean | null,"opponent_team_id"?: string | null,"site"?: string | null,"starts_at"?: string,"status"?: Database["public"]['Enums']["match_status"],"team_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "matches_opponent_team_id_fkey"
      columns: ["opponent_team_id"]
isOneToOne: false
      referencedRelation: "teams"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "matches_team_id_fkey"
      columns: ["team_id"]
isOneToOne: false
      referencedRelation: "teams"
      referencedColumns: ["id"]
    }
                  ]
                },"notes": {
                  Row: {
                    "author_id": string | null,"body": string,"created_at": string,"id": string,"match_id": string | null,"person_id": string | null,"person2_id": string | null,"search": unknown,"subject": Database["public"]['Enums']["note_subject"],"team_id": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "author_id"?: string | null,"body": string,"created_at"?: string,"id"?: string,"match_id"?: string | null,"person_id"?: string | null,"person2_id"?: string | null,"search"?: never,"subject": Database["public"]['Enums']["note_subject"],"team_id"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "author_id"?: string | null,"body"?: string,"created_at"?: string,"id"?: string,"match_id"?: string | null,"person_id"?: string | null,"person2_id"?: string | null,"search"?: never,"subject"?: Database["public"]['Enums']["note_subject"],"team_id"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "notes_match_id_fkey"
      columns: ["match_id"]
isOneToOne: false
      referencedRelation: "match_results"
      referencedColumns: ["match_id"]
    },{
      foreignKeyName: "notes_match_id_fkey"
      columns: ["match_id"]
isOneToOne: false
      referencedRelation: "matches"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notes_person_id_fkey"
      columns: ["person_id"]
isOneToOne: false
      referencedRelation: "people"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notes_person2_id_fkey"
      columns: ["person2_id"]
isOneToOne: false
      referencedRelation: "people"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notes_team_id_fkey"
      columns: ["team_id"]
isOneToOne: false
      referencedRelation: "teams"
      referencedColumns: ["id"]
    }
                  ]
                },"people": {
                  Row: {
                    "city": string | null,"created_at": string,"created_by": string | null,"full_name": string,"gender": Database["public"]['Enums']["gender"],"handedness": Database["public"]['Enums']["handedness"] | null,"id": string,"preferred_side": Database["public"]['Enums']["court_side"] | null,"updated_at": string,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "city"?: string | null,"created_at"?: string,"created_by"?: string | null,"full_name": string,"gender"?: Database["public"]['Enums']["gender"],"handedness"?: Database["public"]['Enums']["handedness"] | null,"id"?: string,"preferred_side"?: Database["public"]['Enums']["court_side"] | null,"updated_at"?: string,"user_id"?: string | null
                  }
                  Update: {
                    "city"?: string | null,"created_at"?: string,"created_by"?: string | null,"full_name"?: string,"gender"?: Database["public"]['Enums']["gender"],"handedness"?: Database["public"]['Enums']["handedness"] | null,"id"?: string,"preferred_side"?: Database["public"]['Enums']["court_side"] | null,"updated_at"?: string,"user_id"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"person_aliases": {
                  Row: {
                    "alias": string,"created_at": string,"id": string,"person_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "alias": string,"created_at"?: string,"id"?: string,"person_id": string
                  }
                  Update: {
                    "alias"?: string,"created_at"?: string,"id"?: string,"person_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "person_aliases_person_id_fkey"
      columns: ["person_id"]
isOneToOne: false
      referencedRelation: "people"
      referencedColumns: ["id"]
    }
                  ]
                },"person_contacts": {
                  Row: {
                    "created_at": string,"id": string,"kind": Database["public"]['Enums']["contact_kind"],"label": string | null,"person_id": string,"value": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"kind": Database["public"]['Enums']["contact_kind"],"label"?: string | null,"person_id": string,"value": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"kind"?: Database["public"]['Enums']["contact_kind"],"label"?: string | null,"person_id"?: string,"value"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "person_contacts_person_id_fkey"
      columns: ["person_id"]
isOneToOne: false
      referencedRelation: "people"
      referencedColumns: ["id"]
    }
                  ]
                },"person_external_ids": {
                  Row: {
                    "created_at": string,"external_id": string,"id": string,"person_id": string,"source": string,"url": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"external_id": string,"id"?: string,"person_id": string,"source": string,"url"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"external_id"?: string,"id"?: string,"person_id"?: string,"source"?: string,"url"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "person_external_ids_person_id_fkey"
      columns: ["person_id"]
isOneToOne: false
      referencedRelation: "people"
      referencedColumns: ["id"]
    }
                  ]
                },"play_sessions": {
                  Row: {
                    "allow_singles": boolean,"balance_weight": number,"closed": boolean,"courts": number,"created_at": string,"created_by": string | null,"current_round": number,"id": string,"kind": Database["public"]['Enums']["session_kind"],"location": string | null,"played_on": string,"rounds_planned": number,"seed": number,"sport": Database["public"]['Enums']["sport"],"title": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "allow_singles"?: boolean,"balance_weight"?: number,"closed"?: boolean,"courts"?: number,"created_at"?: string,"created_by"?: string | null,"current_round"?: number,"id"?: string,"kind": Database["public"]['Enums']["session_kind"],"location"?: string | null,"played_on"?: string,"rounds_planned"?: number,"seed"?: number,"sport"?: Database["public"]['Enums']["sport"],"title"?: string | null
                  }
                  Update: {
                    "allow_singles"?: boolean,"balance_weight"?: number,"closed"?: boolean,"courts"?: number,"created_at"?: string,"created_by"?: string | null,"current_round"?: number,"id"?: string,"kind"?: Database["public"]['Enums']["session_kind"],"location"?: string | null,"played_on"?: string,"rounds_planned"?: number,"seed"?: number,"sport"?: Database["public"]['Enums']["sport"],"title"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"rating_snapshots": {
                  Row: {
                    "as_of": string,"created_at": string,"entered_by": string | null,"id": string,"person_id": string,"source": Database["public"]['Enums']["rating_source"],"source_url": string | null,"value": number
                  }
                  ComputedFields: never
                  Insert: {
                    "as_of": string,"created_at"?: string,"entered_by"?: string | null,"id"?: string,"person_id": string,"source": Database["public"]['Enums']["rating_source"],"source_url"?: string | null,"value": number
                  }
                  Update: {
                    "as_of"?: string,"created_at"?: string,"entered_by"?: string | null,"id"?: string,"person_id"?: string,"source"?: Database["public"]['Enums']["rating_source"],"source_url"?: string | null,"value"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "rating_snapshots_person_id_fkey"
      columns: ["person_id"]
isOneToOne: false
      referencedRelation: "people"
      referencedColumns: ["id"]
    }
                  ]
                },"score_events": {
                  Row: {
                    "after": NonNullable<Json>,"before": Json | null,"edited_at": string,"edited_by": string | null,"id": number,"line_id": string,"match_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "after": NonNullable<Json>,"before"?: Json | null,"edited_at"?: string,"edited_by"?: string | null,"id"?: never,"line_id": string,"match_id": string
                  }
                  Update: {
                    "after"?: NonNullable<Json>,"before"?: Json | null,"edited_at"?: string,"edited_by"?: string | null,"id"?: never,"line_id"?: string,"match_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "score_events_line_id_fkey"
      columns: ["line_id"]
isOneToOne: false
      referencedRelation: "match_lines"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "score_events_match_id_fkey"
      columns: ["match_id"]
isOneToOne: false
      referencedRelation: "match_results"
      referencedColumns: ["match_id"]
    },{
      foreignKeyName: "score_events_match_id_fkey"
      columns: ["match_id"]
isOneToOne: false
      referencedRelation: "matches"
      referencedColumns: ["id"]
    }
                  ]
                },"session_byes": {
                  Row: {
                    "person_id": string,"round": number,"session_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "person_id": string,"round": number,"session_id": string
                  }
                  Update: {
                    "person_id"?: string,"round"?: number,"session_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "session_byes_person_id_fkey"
      columns: ["person_id"]
isOneToOne: false
      referencedRelation: "people"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "session_byes_session_id_fkey"
      columns: ["session_id"]
isOneToOne: false
      referencedRelation: "play_sessions"
      referencedColumns: ["id"]
    }
                  ]
                },"session_games": {
                  Row: {
                    "a1": string,"a2": string | null,"b1": string,"b2": string | null,"court": number,"id": string,"round": number,"score_a": number | null,"score_b": number | null,"session_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "a1": string,"a2"?: string | null,"b1": string,"b2"?: string | null,"court": number,"id"?: string,"round": number,"score_a"?: number | null,"score_b"?: number | null,"session_id": string
                  }
                  Update: {
                    "a1"?: string,"a2"?: string | null,"b1"?: string,"b2"?: string | null,"court"?: number,"id"?: string,"round"?: number,"score_a"?: number | null,"score_b"?: number | null,"session_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "session_games_a1_fkey"
      columns: ["a1"]
isOneToOne: false
      referencedRelation: "people"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "session_games_a2_fkey"
      columns: ["a2"]
isOneToOne: false
      referencedRelation: "people"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "session_games_b1_fkey"
      columns: ["b1"]
isOneToOne: false
      referencedRelation: "people"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "session_games_b2_fkey"
      columns: ["b2"]
isOneToOne: false
      referencedRelation: "people"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "session_games_session_id_fkey"
      columns: ["session_id"]
isOneToOne: false
      referencedRelation: "play_sessions"
      referencedColumns: ["id"]
    }
                  ]
                },"session_players": {
                  Row: {
                    "arrived_round": number,"left_after_round": number | null,"person_id": string,"rating": number | null,"session_id": string,"slot": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "arrived_round"?: number,"left_after_round"?: number | null,"person_id": string,"rating"?: number | null,"session_id": string,"slot"?: number | null
                  }
                  Update: {
                    "arrived_round"?: number,"left_after_round"?: number | null,"person_id"?: string,"rating"?: number | null,"session_id"?: string,"slot"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "session_players_person_id_fkey"
      columns: ["person_id"]
isOneToOne: false
      referencedRelation: "people"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "session_players_session_id_fkey"
      columns: ["session_id"]
isOneToOne: false
      referencedRelation: "play_sessions"
      referencedColumns: ["id"]
    }
                  ]
                },"team_members": {
                  Row: {
                    "created_at": string,"person_id": string,"role": Database["public"]['Enums']["team_role"],"team_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"person_id": string,"role"?: Database["public"]['Enums']["team_role"],"team_id": string
                  }
                  Update: {
                    "created_at"?: string,"person_id"?: string,"role"?: Database["public"]['Enums']["team_role"],"team_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "team_members_person_id_fkey"
      columns: ["person_id"]
isOneToOne: false
      referencedRelation: "people"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "team_members_team_id_fkey"
      columns: ["team_id"]
isOneToOne: false
      referencedRelation: "teams"
      referencedColumns: ["id"]
    }
                  ]
                },"teams": {
                  Row: {
                    "age_division": string,"area": string | null,"combined_limit": number | null,"created_at": string,"created_by": string | null,"district": string | null,"doubles_lines": number,"gender_rule": Database["public"]['Enums']["gender_rule"],"id": string,"individual_max": number | null,"is_ours": boolean,"league_type": Database["public"]['Enums']["league_type"],"level": number,"name": string,"partner_gap_max": number | null,"season": string | null,"section": string | null,"singles_lines": number
                  }
                  ComputedFields: never
                  Insert: {
                    "age_division"?: string,"area"?: string | null,"combined_limit"?: number | null,"created_at"?: string,"created_by"?: string | null,"district"?: string | null,"doubles_lines"?: number,"gender_rule"?: Database["public"]['Enums']["gender_rule"],"id"?: string,"individual_max"?: number | null,"is_ours"?: boolean,"league_type"?: Database["public"]['Enums']["league_type"],"level": number,"name": string,"partner_gap_max"?: number | null,"season"?: string | null,"section"?: string | null,"singles_lines"?: number
                  }
                  Update: {
                    "age_division"?: string,"area"?: string | null,"combined_limit"?: number | null,"created_at"?: string,"created_by"?: string | null,"district"?: string | null,"doubles_lines"?: number,"gender_rule"?: Database["public"]['Enums']["gender_rule"],"id"?: string,"individual_max"?: number | null,"is_ours"?: boolean,"league_type"?: Database["public"]['Enums']["league_type"],"level"?: number,"name"?: string,"partner_gap_max"?: number | null,"season"?: string | null,"section"?: string | null,"singles_lines"?: number
                  }
                  Relationships: [
                    
                  ]
                }
          }
          Views: {
            "match_results": {
                  Row: {
                    "lines_lost": number | null,"lines_pending": number | null,"lines_won": number | null,"match_id": string
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                },"pair_records": {
                  Row: {
                    "lined_up": number | null,"losses": number | null,"person_a": string | null,"person_b": string | null,"played": number | null,"wins": number | null
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                }
          }
          Functions: {
            "can_manage_team":
{ Args: { "p_team": string }; Returns: boolean
                           },
"can_score_match":
{ Args: { "p_match": string }; Returns: boolean
                           },
"is_admin":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"is_member":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"is_on_team":
{ Args: { "p_team": string }; Returns: boolean
                           },
"my_person_id":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"save_line_score":
{ Args: { "p_line_id": string,"p_outcome"?: Database["public"]['Enums']["line_outcome"],"p_sets": Json,"p_them"?: (string)[],"p_winner": Database["public"]['Enums']["line_side"] }; Returns: undefined
                           },
"search_notes":
{ Args: { "max_results"?: number,"q": string }; Returns: {
              "author_id": string | null,
"body": string,
"created_at": string,
"id": string,
"match_id": string | null,
"person_id": string | null,
"person2_id": string | null,
"search": unknown,
"subject": Database["public"]['Enums']["note_subject"],
"team_id": string | null,
"updated_at": string
            }[]
                          SetofOptions: {
        from: "*"
        to: "notes"
        isOneToOne: false
        isSetofReturn: true
      } },
"search_people":
{ Args: { "max_results"?: number,"q": string }; Returns: {
              "full_name": string,"gender": Database["public"]['Enums']["gender"],"id": string,"matched_alias": string,"score": number
            }[]
                           }
          }
          Enums: {
            "availability_status": "yes"|"no"|"maybe","contact_kind": "email"|"phone"|"other","court_side": "deuce"|"ad"|"either","gender": "M"|"F"|"X","gender_rule": "men"|"women"|"mixed"|"open","handedness": "R"|"L","league_type": "adult"|"mixed"|"combo"|"tri_level"|"singles"|"doubles"|"other","line_kind": "singles"|"doubles","line_outcome": "played"|"retired"|"default"|"timed","line_side": "us"|"them","match_status": "scheduled"|"completed"|"cancelled"|"postponed","note_subject": "person"|"pairing"|"match"|"team","rating_source": "USTA_NTRP_YE"|"USTA_SELF"|"TENNISRECORD_EST"|"UTR_SINGLES"|"UTR_DOUBLES"|"UTR_P"|"WTN"|"MANUAL","session_kind": "quads"|"practice","sport": "tennis"|"pickleball","team_role": "captain"|"co_captain"|"player"
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Insert: infer I
    }
    ? I
    : never
  : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Update: infer U
    }
    ? U
    : never
  : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            "availability_status": ["yes", "no", "maybe"],"contact_kind": ["email", "phone", "other"],"court_side": ["deuce", "ad", "either"],"gender": ["M", "F", "X"],"gender_rule": ["men", "women", "mixed", "open"],"handedness": ["R", "L"],"league_type": ["adult", "mixed", "combo", "tri_level", "singles", "doubles", "other"],"line_kind": ["singles", "doubles"],"line_outcome": ["played", "retired", "default", "timed"],"line_side": ["us", "them"],"match_status": ["scheduled", "completed", "cancelled", "postponed"],"note_subject": ["person", "pairing", "match", "team"],"rating_source": ["USTA_NTRP_YE", "USTA_SELF", "TENNISRECORD_EST", "UTR_SINGLES", "UTR_DOUBLES", "UTR_P", "WTN", "MANUAL"],"session_kind": ["quads", "practice"],"sport": ["tennis", "pickleball"],"team_role": ["captain", "co_captain", "player"]
          }
        }
} as const
