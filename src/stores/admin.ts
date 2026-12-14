// SPDX-License-Identifier: AGPL-3.0-or-later
import { MeshError } from '../mesh/MeshError';
import { services } from './services';

/** Admin-only writes check the current roles first, per the spec. */
export async function requireAdmin(circle: string): Promise<void> {
  const { mesh } = services();
  const me = mesh.address();
  const roles = await mesh.roles(circle);
  if (!me || roles[me] !== 'admin')
    throw new MeshError('NOT_ADMIN', 'Only admins can do this');
}
