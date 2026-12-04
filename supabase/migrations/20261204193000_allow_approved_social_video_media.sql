update storage.buckets
set allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/webm'],
    file_size_limit = 52428800
where id = 'studio-social-publishing';
