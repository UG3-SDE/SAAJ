import { apiRequest } from './api'

export interface ClubRequest {
  id: string
  requesterId: string
  requesterName: string
  name: string
  category: string
  shortDescription: string
  description: string
  status: 'PENDING' | 'APPROVED' | 'REJECTED'
  reviewedBy?: string | null
  reviewerName?: string | null
  reviewNote: string
  createdClubId: string | null
  createdAt: string
  reviewedAt: string | null
}

export function submitClubRequest(input: {
  name: string
  category: string
  shortDescription?: string
  description: string
}): Promise<ClubRequest> {
  return apiRequest<ClubRequest>('/api/club-requests', {
    method: 'POST',
    body: {
      name: input.name,
      category: input.category,
      shortDescription: input.shortDescription ?? '',
      description: input.description,
    },
  })
}

export function listMyClubRequests(signal?: AbortSignal): Promise<ClubRequest[]> {
  return apiRequest<ClubRequest[]>('/api/club-requests/mine', { signal })
}

export function listAdminClubRequests(signal?: AbortSignal): Promise<ClubRequest[]> {
  return apiRequest<ClubRequest[]>('/api/admin/club-requests', { signal })
}

export function approveClubRequest(requestId: string, reason = ''): Promise<ClubRequest> {
  return apiRequest<ClubRequest>(`/api/admin/club-requests/${requestId}/approve`, {
    method: 'POST',
    body: { reason },
  })
}

export function rejectClubRequest(requestId: string, reason: string): Promise<ClubRequest> {
  return apiRequest<ClubRequest>(`/api/admin/club-requests/${requestId}/reject`, {
    method: 'POST',
    body: { reason },
  })
}
