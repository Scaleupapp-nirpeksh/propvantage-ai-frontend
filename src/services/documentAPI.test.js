import { api, documentAPI } from './api';

describe('documentAPI uses the server routes', () => {
  afterEach(() => jest.restoreAllMocks());

  test('upload posts to /documents/upload with the fields the server reads', async () => {
    const post = jest.spyOn(api, 'post').mockResolvedValue({ data: { success: true } });
    const file = new Blob(['%PDF'], { type: 'application/pdf' });
    await documentAPI.uploadDocument({
      file, associatedResource: 'l1', resourceType: 'Lead', category: 'c1', tags: ['agreement', 'signed'], title: undefined,
    });
    const [url, form] = post.mock.calls[0];
    expect(url).toBe('/documents/upload');
    expect(form.get('categoryId')).toBe('c1');
    expect(form.get('category')).toBeNull();
    expect(form.get('tags')).toBe('agreement,signed');
    expect(form.get('resourceType')).toBe('Lead');
    expect(form.has('title')).toBe(false);
  });

  test('a new version posts the file to /documents/:id/new-version', async () => {
    const post = jest.spyOn(api, 'post').mockResolvedValue({ data: {} });
    await documentAPI.createDocumentVersion('d1', { file: new Blob(['x']), changeLog: 'Signed copy' });
    const [url, form] = post.mock.calls[0];
    expect(url).toBe('/documents/d1/new-version');
    expect(form.get('changeLog')).toBe('Signed copy');
  });

  test('list, view, approve and the file link use routes the server has', async () => {
    const get = jest.spyOn(api, 'get').mockResolvedValue({ data: {} });
    const post = jest.spyOn(api, 'post').mockResolvedValue({ data: {} });
    await documentAPI.getDocuments({ resourceType: 'Lead' });
    await documentAPI.getDocument('d1');
    await documentAPI.searchDocuments('possession');
    await documentAPI.getDocumentLink('d1');
    await documentAPI.approveDocument('d1', { comment: 'ok' });
    expect(get.mock.calls.map((c) => c[0])).toEqual(['/documents', '/documents/d1', '/documents/search', '/files/d1/download']);
    expect(get.mock.calls[2][1]).toEqual({ params: { q: 'possession' } });
    expect(post.mock.calls[0][0]).toBe('/documents/d1/approve');
  });
});
