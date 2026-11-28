import api, { NeedsAuthenticationError, route } from '@forge/api'

type Query = Readonly<Record<string, string>>
export type JiraGet = (path: string, query?: Query) => Promise<{ status: number, body: unknown }>

export function isJiraConsentError(error: unknown): boolean {
  return error instanceof NeedsAuthenticationError && error.serviceKey === 'atlassian-token-service-key'
}

function jiraRoute(path: string, query: Query = {}) {
  const params = new URLSearchParams(query)
  if (path === '/rest/agile/1.0/board') return route`/rest/agile/1.0/board?${params}`

  const board = /^\/rest\/agile\/1\.0\/board\/([1-9][0-9]*)(?:\/(configuration|project\/full|sprint))?$/.exec(path)
  if (board) {
    const [, boardId, endpoint] = board
    switch (endpoint) {
      case 'configuration': return route`/rest/agile/1.0/board/${boardId}/configuration`
      case 'project/full': return params.size === 0
        ? route`/rest/agile/1.0/board/${boardId}/project/full`
        : route`/rest/agile/1.0/board/${boardId}/project/full?${params}`
      case 'sprint': return route`/rest/agile/1.0/board/${boardId}/sprint?${params}`
      default: return route`/rest/agile/1.0/board/${boardId}`
    }
  }

  const sprint = /^\/rest\/agile\/1\.0\/sprint\/([1-9][0-9]*)$/.exec(path)
  if (sprint) return route`/rest/agile/1.0/sprint/${sprint[1]}`

  const sprintIssues = /^\/rest\/software\/1\.0\/sprint\/([1-9][0-9]*)\/issue$/.exec(path)
  if (sprintIssues) return route`/rest/software/1.0/sprint/${sprintIssues[1]}/issue?${params}`

  const boardIssues = /^\/rest\/software\/1\.0\/board\/([1-9][0-9]*)\/sprint\/([1-9][0-9]*)\/issue$/.exec(path)
  if (boardIssues) return route`/rest/software/1.0/board/${boardIssues[1]}/sprint/${boardIssues[2]}/issue?${params}`

  if (path === '/rest/api/3/search/jql') {
    const reconcileIssues = params.get('reconcileIssues')
    if (reconcileIssues !== null) {
      params.delete('reconcileIssues')
      for (const id of reconcileIssues.split(',')) params.append('reconcileIssues', id)
    }
    return route`/rest/api/3/search/jql?${params}`
  }

  const filter = /^\/rest\/api\/3\/filter\/([1-9][0-9]*)$/.exec(path)
  if (filter) return route`/rest/api/3/filter/${filter[1]}`

  const project = /^\/rest\/api\/3\/project\/([1-9][0-9]*)$/.exec(path)
  if (project) return route`/rest/api/3/project/${project[1]}`

  const issueType = /^\/rest\/api\/3\/issuetype\/([1-9][0-9]*)$/.exec(path)
  if (issueType) return route`/rest/api/3/issuetype/${issueType[1]}`

  throw new Error('Unsupported Jira read')
}

export function jiraGetAsCaller(): JiraGet {
  return async (path, query) => {
    const response = await api.asUser().requestJira(jiraRoute(path, query), {
      method: 'GET',
      headers: { Accept: 'application/json' },
    })
    const body: unknown = response.status === 200 ? await response.json() : undefined
    return { status: response.status, body }
  }
}
